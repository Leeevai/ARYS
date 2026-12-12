//! Admin JSON API. Every endpoint checks the signed-in user's permissions;
//! every write also passes the same-origin (CSRF) check and is audit-logged.
//!
//!   GET    /api/admin/overview                     any admin
//!   GET    /api/admin/events                       events
//!   POST   /api/admin/events                       events
//!   PUT    /api/admin/events/{id}                  events
//!   DELETE /api/admin/events/{id}                  events
//!   POST   /api/admin/events/{id}/images           events   (raw image bytes)
//!   PUT    /api/admin/events/{id}/cover            events
//!   DELETE /api/admin/images/{id}                  events
//!   GET    /api/admin/tent-requests                tents
//!   PATCH  /api/admin/tent-requests/{id}           tents
//!   DELETE /api/admin/tent-requests/{id}           tents
//!   GET    /api/admin/users?kind=members|admins    members / admins
//!   POST   /api/admin/users                        admins
//!   PATCH  /api/admin/users/{id}                   admins
//!   POST   /api/admin/users/{id}/password          admins
//!   DELETE /api/admin/users/{id}                   members (members) / admins (admins)
//!   GET    /api/admin/audit                        admins
//!   GET    /api/admin/export/{tent-requests|members}.csv

use std::collections::HashMap;

use axum::{
    body::Bytes,
    extract::{Path, Query, State},
    http::{HeaderMap, StatusCode, Uri, header},
    response::{IntoResponse, Response},
};
use serde::Deserialize;
use serde_json::{Value, json};
use worker::wasm_bindgen::JsValue;

use crate::AppState;
use crate::auth::{Perm, User, UserRow, audit, new_password_hash, require_admin, super_emails};
use crate::catalog::{
    amenity_ids, default_offers, load_catalog, parse_offers, parse_theme, save_offers,
};
use crate::crypto::random_bytes;
use crate::data::{SEASONS, TAG_IDS, TENT_STATUSES, VENDOR_STATES, label, tent_label};
use crate::error::{ApiError, ApiResult, bad, ok_json};
use crate::input::{
    boolean, one_of, read_json, require_same_origin, required, text, text_block, text_list,
};
use crate::public::{EventRow, load_events};
use crate::util::{
    PHONE_ERROR, b, beirut_short, csv_cell, is_email, is_slug, json_strings, normalize_phone,
    now_ms, parse_ms, slugify,
};

const MAX_IMAGE_BYTES: usize = 2_000_000;
const MAX_IMAGES_PER_EVENT: f64 = 24.0;

fn db(state: &AppState) -> worker::Result<worker::D1Database> {
    state.env.d1("DB")
}

fn num(v: i64) -> JsValue {
    JsValue::from(v as f64)
}

async fn scalar(state: &AppState, sql: &str, args: &[JsValue]) -> ApiResult<f64> {
    Ok(db(state)?
        .prepare(sql)
        .bind(args)?
        .first::<f64>(Some("n"))
        .await?
        .unwrap_or(0.0))
}

/* ---------------- overview ---------------- */

#[derive(Deserialize)]
struct Count {
    k: String,
    n: f64,
}

#[worker::send]
pub async fn overview(State(state): State<AppState>, headers: HeaderMap) -> ApiResult {
    require_admin(&state, &headers, None).await?;
    let d = db(&state)?;
    let q = |sql: &str| d.prepare(sql);
    let r = d
        .batch(vec![
            q("SELECT (SELECT COUNT(*) FROM tent_requests WHERE status = 'new') AS newTents, (SELECT COUNT(*) FROM tent_requests WHERE status = 'confirmed') AS confirmedTents, (SELECT COUNT(*) FROM tent_requests) AS totalTents, (SELECT COUNT(*) FROM users WHERE is_admin = 0) AS members, (SELECT COUNT(*) FROM users WHERE is_admin = 0 AND created_at >= datetime('now', '-7 days')) AS joinedWeek, (SELECT COUNT(*) FROM events WHERE published = 1 AND datetime(end_at) >= datetime('now')) AS upcomingEvents, (SELECT COUNT(*) FROM users WHERE is_admin = 1) AS admins"),
            q("SELECT date(created_at) AS k, COUNT(*) AS n FROM users WHERE is_admin = 0 AND created_at >= date('now', '-29 days') GROUP BY k"),
            q("SELECT date(created_at) AS k, COUNT(*) AS n FROM tent_requests WHERE created_at >= date('now', '-29 days') GROUP BY k"),
            q("SELECT event_slug || ':' || status AS k, COUNT(*) AS n FROM tent_requests GROUP BY event_slug, status"),
            q("SELECT j.value AS k, COUNT(*) AS n FROM users, json_each(users.interests) AS j GROUP BY j.value"),
            q("SELECT tent_type AS k, COUNT(*) AS n FROM tent_requests GROUP BY tent_type"),
            q("SELECT lang AS k, COUNT(*) AS n FROM users WHERE is_admin = 0 GROUP BY lang"),
            q("SELECT * FROM events ORDER BY datetime(start_at)"),
        ])
        .await?;
    let kpis: Value = r[0]
        .results::<Value>()?
        .into_iter()
        .next()
        .unwrap_or(json!({}));
    let map = |i: usize| -> ApiResult<HashMap<String, f64>> {
        Ok(r[i]
            .results::<Count>()?
            .into_iter()
            .map(|c| (c.k, c.n))
            .collect())
    };
    let (members_daily, tents_daily, by_status, interests, tent_types, langs) =
        (map(1)?, map(2)?, map(3)?, map(4)?, map(5)?, map(6)?);
    let events = r[7].results::<EventRow>()?;

    let now = now_ms();
    let daily: Vec<Value> = (0..30)
        .rev()
        .map(|i| {
            let day = crate::util::iso_day(now - i as f64 * 86_400_000.0);
            json!({ "day": day, "members": members_daily.get(&day).copied().unwrap_or(0.0) as i64, "tents": tents_daily.get(&day).copied().unwrap_or(0.0) as i64 })
        })
        .collect();
    let festivals: Vec<Value> = events
        .iter()
        .map(|e| {
            let counts: serde_json::Map<String, Value> =
                TENT_STATUSES.iter().map(|s| (s.to_string(), json!(by_status.get(&format!("{}:{s}", e.slug)).copied().unwrap_or(0.0) as i64))).collect();
            let total: i64 = counts.values().filter_map(Value::as_i64).sum();
            json!({ "slug": e.slug, "title": e.title_en, "start": e.start_at, "end": e.end_at, "season": e.season, "published": e.published != 0.0, "ended": parse_ms(&e.end_at) < now, "counts": counts, "total": total })
        })
        .collect();
    let to_list = |m: &HashMap<String, f64>| -> Vec<Value> {
        let mut v: Vec<(String, f64)> = m.iter().map(|(k, n)| (k.clone(), *n)).collect();
        v.sort_by(|a, b| b.1.total_cmp(&a.1));
        v.into_iter()
            .map(|(k, n)| json!({ "id": k, "n": n as i64 }))
            .collect()
    };
    Ok(ok_json(json!({
        "kpis": kpis,
        "daily": daily,
        "festivals": festivals,
        "interests": to_list(&interests),
        "tentTypes": to_list(&tent_types),
        "langs": { "en": langs.get("en").copied().unwrap_or(0.0) as i64, "ar": langs.get("ar").copied().unwrap_or(0.0) as i64 },
    })))
}

/* ---------------- events ---------------- */

struct EventInput {
    slug: Option<String>,
    season: String,
    loc: Vec<(&'static str, String)>,
    maps_query: String,
    highlights_en: Vec<String>,
    highlights_ar: Vec<String>,
    tags: Vec<String>,
    vendors: String,
    start_at: String,
    end_at: String,
    published: bool,
    theme: String,
    entry: (String, String),
    amenities: Vec<String>,
    program: String,
    vendor_info: (String, String),
    link: String,
    contact_phone: String,
    show_prices: bool,
    requests_close_at: Option<String>,
}

fn localized_block(body: &Value, field: &str, lang: &str, max: usize) -> ApiResult<String> {
    let v = body.get(field).cloned().unwrap_or(Value::Null);
    let label = format!("{field} ({lang})");
    let inner = json!({ label.as_str(): v.get(lang).cloned().unwrap_or(Value::Null) });
    Ok(text_block(&inner, &label, max, false)?.unwrap_or_default())
}

/// `program: [{ when: {en, ar}, title: {en, ar} }]` (up to 40 items)
fn parse_program(body: &Value) -> ApiResult<String> {
    let items = match body.get("program") {
        None | Some(Value::Null) => return Ok("[]".into()),
        Some(Value::Array(items)) if items.len() <= 40 => items,
        _ => return Err(bad("program must be a list of up to 40 items")),
    };
    let mut out = vec![];
    for it in items {
        let when = (
            localized(it, "when", "en", 60, false)?,
            localized(it, "when", "ar", 60, false)?,
        );
        let title = (
            localized(it, "title", "en", 140, false)?,
            localized(it, "title", "ar", 140, false)?,
        );
        if title.0.is_empty() && title.1.is_empty() {
            continue;
        }
        out.push(json!({ "when": { "en": when.0, "ar": when.1 }, "title": { "en": title.0, "ar": title.1 } }));
    }
    Ok(Value::Array(out).to_string())
}

fn parse_link(body: &Value) -> ApiResult<String> {
    match text(body, "link", 300, false)? {
        None => Ok(String::new()),
        Some(l) if l.starts_with("https://") && !l.contains(' ') && l.len() > 12 => Ok(l),
        Some(_) => Err(bad(
            "link must be a full web address starting with https://",
        )),
    }
}

fn localized(body: &Value, field: &str, lang: &str, max: usize, req: bool) -> ApiResult<String> {
    let v = body.get(field).cloned().unwrap_or(Value::Null);
    let label = format!("{field} ({lang})");
    let inner = json!({ label.as_str(): v.get(lang).cloned().unwrap_or(Value::Null) });
    Ok(text(&inner, &label, max, req)?.unwrap_or_default())
}

fn iso_time(body: &Value, field: &str) -> ApiResult<String> {
    let s = required(body, field, 40)?;
    let has_offset = s.ends_with('Z')
        || s.get(s.len().saturating_sub(6)..)
            .is_some_and(|t| t.starts_with('+') || t.starts_with('-'));
    if !s.contains('T') || !has_offset || parse_ms(&s).is_nan() {
        return Err(bad(format!(
            "{field} must be a date and time like 2026-12-11T16:00:00+02:00"
        )));
    }
    Ok(s)
}

fn parse_event(body: &Value) -> ApiResult<EventInput> {
    let slug = text(body, "slug", 80, false)?;
    if let Some(s) = &slug
        && !is_slug(s)
    {
        return Err(bad(
            "slug may only use lowercase letters, numbers and dashes",
        ));
    }
    let season = one_of(body, "season", &SEASONS)?;
    let mut loc = vec![];
    for (field, max, req) in [
        ("title", 120, true),
        ("tagline", 300, false),
        ("hours", 120, false),
        ("venue", 120, false),
        ("city", 80, false),
    ] {
        loc.push((field, localized(body, field, "en", max, req)?));
        loc.push((field, localized(body, field, "ar", max, req)?));
    }
    let highlights = body.get("highlights").cloned().unwrap_or(json!({}));
    let start_at = iso_time(body, "start")?;
    let end_at = iso_time(body, "end")?;
    if parse_ms(&end_at) < parse_ms(&start_at) {
        return Err(bad("The end must be after the start"));
    }
    let requests_close_at = match body.get("requestsCloseAt") {
        None | Some(Value::Null) => None,
        Some(Value::String(s)) if s.is_empty() => None,
        Some(_) => Some(iso_time(body, "requestsCloseAt")?),
    };
    let contact_phone = match text(body, "contactPhone", 40, false)? {
        Some(p) => normalize_phone(&p).ok_or_else(|| bad(PHONE_ERROR))?,
        None => String::new(),
    };
    Ok(EventInput {
        theme: parse_theme(body, &season)?,
        entry: (
            localized(body, "entry", "en", 120, false)?,
            localized(body, "entry", "ar", 120, false)?,
        ),
        amenities: crate::input::id_list(body, "amenities", &amenity_ids()),
        program: parse_program(body)?,
        vendor_info: (
            localized_block(body, "vendorInfo", "en", 1500)?,
            localized_block(body, "vendorInfo", "ar", 1500)?,
        ),
        link: parse_link(body)?,
        contact_phone,
        show_prices: boolean(body, "showPrices").unwrap_or(true),
        requests_close_at,
        slug,
        season,
        loc,
        maps_query: text(body, "mapsQuery", 200, false)?.unwrap_or_default(),
        highlights_en: text_list(&highlights, "en", 12, 160)?,
        highlights_ar: text_list(&highlights, "ar", 12, 160)?,
        tags: crate::input::id_list(body, "tags", &TAG_IDS),
        vendors: one_of(body, "vendors", &VENDOR_STATES)?,
        start_at,
        end_at,
        published: boolean(body, "published").unwrap_or(true),
    })
}

fn event_args(e: &EventInput) -> Vec<JsValue> {
    let mut args: Vec<JsValue> = vec![e.season.as_str().into()];
    args.extend(e.loc.iter().map(|(_, v)| JsValue::from(v.as_str())));
    let j =
        |v: &Vec<String>| JsValue::from(serde_json::to_string(v).unwrap_or_else(|_| "[]".into()));
    args.extend([
        e.maps_query.as_str().into(),
        j(&e.highlights_en),
        j(&e.highlights_ar),
        j(&e.tags),
        e.vendors.as_str().into(),
        e.start_at.as_str().into(),
        e.end_at.as_str().into(),
        b(e.published).into(),
        e.theme.as_str().into(),
        e.entry.0.as_str().into(),
        e.entry.1.as_str().into(),
        j(&e.amenities),
        e.program.as_str().into(),
        e.vendor_info.0.as_str().into(),
        e.vendor_info.1.as_str().into(),
        e.link.as_str().into(),
        e.contact_phone.as_str().into(),
        b(e.show_prices).into(),
        e.requests_close_at
            .as_deref()
            .map(JsValue::from)
            .unwrap_or(JsValue::NULL),
    ]);
    args
}

async fn event_by_id(state: &AppState, id: i64) -> ApiResult<EventRow> {
    db(state)?
        .prepare("SELECT * FROM events WHERE id = ?1")
        .bind(&[num(id)])?
        .first::<EventRow>(None)
        .await?
        .ok_or(ApiError::NotFound)
}

async fn one_event_json(state: &AppState, id: i64) -> ApiResult<Value> {
    load_events(state, true)
        .await?
        .into_iter()
        .find(|e| e["id"].as_i64() == Some(id))
        .ok_or(ApiError::NotFound)
}

#[worker::send]
pub async fn list_events(State(state): State<AppState>, headers: HeaderMap) -> ApiResult {
    require_admin(&state, &headers, Some(Perm::Events)).await?;
    Ok(ok_json(
        json!({ "events": load_events(&state, true).await? }),
    ))
}

#[worker::send]
pub async fn create_event(
    State(state): State<AppState>,
    uri: Uri,
    headers: HeaderMap,
    body: Bytes,
) -> ApiResult {
    require_same_origin(&uri, &headers)?;
    let user = require_admin(&state, &headers, Some(Perm::Events)).await?;
    let body = read_json(&headers, &body)?;
    let input = parse_event(&body)?;
    let catalog = load_catalog(&state).await?;
    let (tents, services) = parse_offers(&body, &catalog)?;
    let (default_tents, default_services) = default_offers(&catalog);
    let year = input.start_at.get(..4).unwrap_or("");
    let base = input.slug.clone().unwrap_or_else(|| {
        let s = slugify(&input.loc[0].1);
        if s.ends_with(year) {
            s
        } else {
            format!("{s}-{year}")
        }
    });
    if base.is_empty() {
        return Err(bad("Please give the festival an English title"));
    }
    let mut slug = base.clone();
    for n in 2..20 {
        if scalar(
            &state,
            "SELECT COUNT(*) AS n FROM events WHERE slug = ?1",
            &[slug.as_str().into()],
        )
        .await?
            == 0.0
        {
            break;
        }
        slug = format!("{base}-{n}");
    }
    let mut args: Vec<JsValue> = vec![slug.as_str().into()];
    args.extend(event_args(&input));
    args.push(num(user.id));
    db(&state)?
        .prepare("INSERT INTO events (slug, season, title_en, title_ar, tagline_en, tagline_ar, hours_en, hours_ar, venue_en, venue_ar, city_en, city_ar, maps_query, highlights_en, highlights_ar, tags, vendors, start_at, end_at, published, theme, entry_en, entry_ar, amenities, program, vendor_info_en, vendor_info_ar, link_url, contact_phone, show_prices, requests_close_at, created_by) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18, ?19, ?20, ?21, ?22, ?23, ?24, ?25, ?26, ?27, ?28, ?29, ?30, ?31, ?32)")
        .bind(&args)?
        .run()
        .await?;
    let id = scalar(
        &state,
        "SELECT id AS n FROM events WHERE slug = ?1",
        &[slug.as_str().into()],
    )
    .await? as i64;
    save_offers(
        &state,
        id,
        Some(tents.unwrap_or(default_tents)),
        Some(services.unwrap_or(default_services)),
    )
    .await?;
    audit(
        &state,
        &user,
        "event.create",
        &format!("event:{slug}"),
        &input.loc[0].1,
    )
    .await;
    Ok((
        StatusCode::CREATED,
        axum::Json(json!({ "ok": true, "event": one_event_json(&state, id).await? })),
    )
        .into_response())
}

#[worker::send]
pub async fn update_event(
    State(state): State<AppState>,
    Path(id): Path<i64>,
    uri: Uri,
    headers: HeaderMap,
    body: Bytes,
) -> ApiResult {
    require_same_origin(&uri, &headers)?;
    let user = require_admin(&state, &headers, Some(Perm::Events)).await?;
    let existing = event_by_id(&state, id).await?;
    let body = read_json(&headers, &body)?;
    let input = parse_event(&body)?;
    let catalog = load_catalog(&state).await?;
    let (tents, services) = parse_offers(&body, &catalog)?;
    let mut args = event_args(&input);
    args.push(num(id));
    db(&state)?
        .prepare("UPDATE events SET season = ?1, title_en = ?2, title_ar = ?3, tagline_en = ?4, tagline_ar = ?5, hours_en = ?6, hours_ar = ?7, venue_en = ?8, venue_ar = ?9, city_en = ?10, city_ar = ?11, maps_query = ?12, highlights_en = ?13, highlights_ar = ?14, tags = ?15, vendors = ?16, start_at = ?17, end_at = ?18, published = ?19, theme = ?20, entry_en = ?21, entry_ar = ?22, amenities = ?23, program = ?24, vendor_info_en = ?25, vendor_info_ar = ?26, link_url = ?27, contact_phone = ?28, show_prices = ?29, requests_close_at = ?30, updated_at = datetime('now') WHERE id = ?31")
        .bind(&args)?
        .run()
        .await?;
    save_offers(&state, id, tents, services).await?;
    audit(
        &state,
        &user,
        "event.update",
        &format!("event:{}", existing.slug),
        &input.loc[0].1,
    )
    .await;
    Ok(ok_json(
        json!({ "ok": true, "event": one_event_json(&state, id).await? }),
    ))
}

#[derive(Deserialize)]
struct KeyRow {
    key: String,
}

#[worker::send]
pub async fn delete_event(
    State(state): State<AppState>,
    Path(id): Path<i64>,
    uri: Uri,
    headers: HeaderMap,
) -> ApiResult {
    require_same_origin(&uri, &headers)?;
    let user = require_admin(&state, &headers, Some(Perm::Events)).await?;
    let existing = event_by_id(&state, id).await?;
    let keys = db(&state)?
        .prepare("SELECT key FROM event_images WHERE event_id = ?1")
        .bind(&[num(id)])?
        .all()
        .await?
        .results::<KeyRow>()?;
    let kv = state.env.kv("IMAGES")?;
    for k in keys {
        kv.delete(&k.key).await?;
    }
    db(&state)?
        .prepare("DELETE FROM events WHERE id = ?1")
        .bind(&[num(id)])?
        .run()
        .await?;
    audit(
        &state,
        &user,
        "event.delete",
        &format!("event:{}", existing.slug),
        &existing.title_en,
    )
    .await;
    Ok(ok_json(json!({ "ok": true })))
}

fn sniff(bytes: &[u8]) -> Option<&'static str> {
    match bytes {
        [0xFF, 0xD8, 0xFF, ..] => Some("image/jpeg"),
        [0x89, b'P', b'N', b'G', ..] => Some("image/png"),
        [
            b'R',
            b'I',
            b'F',
            b'F',
            _,
            _,
            _,
            _,
            b'W',
            b'E',
            b'B',
            b'P',
            ..,
        ] => Some("image/webp"),
        [
            _,
            _,
            _,
            _,
            b'f',
            b't',
            b'y',
            b'p',
            b'a',
            b'v',
            b'i',
            b'f',
            ..,
        ] => Some("image/avif"),
        _ => None,
    }
}

#[worker::send]
pub async fn upload_image(
    State(state): State<AppState>,
    Path(id): Path<i64>,
    Query(q): Query<HashMap<String, String>>,
    uri: Uri,
    headers: HeaderMap,
    body: Bytes,
) -> ApiResult {
    require_same_origin(&uri, &headers)?;
    let user = require_admin(&state, &headers, Some(Perm::Events)).await?;
    let event = event_by_id(&state, id).await?;
    if body.len() > MAX_IMAGE_BYTES {
        return Err(ApiError::TooLarge);
    }
    let Some(mime) = sniff(&body) else {
        return Err(bad("Please upload a JPEG, PNG, WebP or AVIF photo"));
    };
    if scalar(
        &state,
        "SELECT COUNT(*) AS n FROM event_images WHERE event_id = ?1",
        &[num(id)],
    )
    .await?
        >= MAX_IMAGES_PER_EVENT
    {
        return Err(bad("This festival already has 24 photos"));
    }
    let dim = |k: &str| {
        q.get(k)
            .and_then(|v| v.parse::<u32>().ok())
            .filter(|v| *v > 0 && *v < 20_000)
            .map(|v| JsValue::from(v as f64))
            .unwrap_or(JsValue::NULL)
    };
    let alt: String = q
        .get("alt")
        .map(|a| crate::util::clean(a))
        .unwrap_or_default()
        .chars()
        .take(160)
        .collect();
    use base64::Engine as _;
    let key = base64::engine::general_purpose::URL_SAFE_NO_PAD.encode(random_bytes(18));
    state
        .env
        .kv("IMAGES")?
        .put_bytes(&key, &body)?
        .metadata(json!({ "mime": mime, "event": event.slug }))?
        .execute()
        .await?;
    let d = db(&state)?;
    d.prepare("INSERT INTO event_images (event_id, key, mime, width, height, bytes, alt, sort) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, (SELECT COALESCE(MAX(sort), 0) + 1 FROM event_images WHERE event_id = ?1))")
        .bind(&[num(id), key.as_str().into(), mime.into(), dim("w"), dim("h"), JsValue::from(body.len() as f64), alt.as_str().into()])?
        .run()
        .await?;
    d.prepare("UPDATE events SET cover_image_id = COALESCE(cover_image_id, (SELECT id FROM event_images WHERE key = ?1)), updated_at = datetime('now') WHERE id = ?2")
        .bind(&[key.as_str().into(), num(id)])?
        .run()
        .await?;
    audit(
        &state,
        &user,
        "event.photo.add",
        &format!("event:{}", event.slug),
        &format!("{} KB", body.len() / 1024),
    )
    .await;
    Ok((
        StatusCode::CREATED,
        axum::Json(json!({ "ok": true, "event": one_event_json(&state, id).await? })),
    )
        .into_response())
}

#[worker::send]
pub async fn set_cover(
    State(state): State<AppState>,
    Path(id): Path<i64>,
    uri: Uri,
    headers: HeaderMap,
    body: Bytes,
) -> ApiResult {
    require_same_origin(&uri, &headers)?;
    let user = require_admin(&state, &headers, Some(Perm::Events)).await?;
    let event = event_by_id(&state, id).await?;
    let image_id = read_json(&headers, &body)?
        .get("imageId")
        .and_then(Value::as_i64)
        .ok_or(bad("imageId is required"))?;
    if scalar(
        &state,
        "SELECT COUNT(*) AS n FROM event_images WHERE id = ?1 AND event_id = ?2",
        &[num(image_id), num(id)],
    )
    .await?
        == 0.0
    {
        return Err(ApiError::NotFound);
    }
    db(&state)?
        .prepare(
            "UPDATE events SET cover_image_id = ?1, updated_at = datetime('now') WHERE id = ?2",
        )
        .bind(&[num(image_id), num(id)])?
        .run()
        .await?;
    audit(
        &state,
        &user,
        "event.cover",
        &format!("event:{}", event.slug),
        "",
    )
    .await;
    Ok(ok_json(
        json!({ "ok": true, "event": one_event_json(&state, id).await? }),
    ))
}

#[derive(Deserialize)]
struct ImageKeyRow {
    key: String,
    event_id: f64,
}

#[worker::send]
pub async fn delete_image(
    State(state): State<AppState>,
    Path(id): Path<i64>,
    uri: Uri,
    headers: HeaderMap,
) -> ApiResult {
    require_same_origin(&uri, &headers)?;
    let user = require_admin(&state, &headers, Some(Perm::Events)).await?;
    let d = db(&state)?;
    let row = d
        .prepare("SELECT key, event_id FROM event_images WHERE id = ?1")
        .bind(&[num(id)])?
        .first::<ImageKeyRow>(None)
        .await?
        .ok_or(ApiError::NotFound)?;
    state.env.kv("IMAGES")?.delete(&row.key).await?;
    d.prepare("DELETE FROM event_images WHERE id = ?1")
        .bind(&[num(id)])?
        .run()
        .await?;
    d.prepare("UPDATE events SET cover_image_id = (SELECT id FROM event_images WHERE event_id = ?1 ORDER BY sort, id LIMIT 1), updated_at = datetime('now') WHERE id = ?1 AND (cover_image_id = ?2 OR cover_image_id IS NULL)")
        .bind(&[row.event_id.into(), num(id)])?
        .run()
        .await?;
    let event_id = row.event_id as i64;
    audit(
        &state,
        &user,
        "event.photo.delete",
        &format!("event:{event_id}"),
        "",
    )
    .await;
    Ok(ok_json(
        json!({ "ok": true, "event": one_event_json(&state, event_id).await? }),
    ))
}

/* ---------------- tent requests ---------------- */

#[derive(Deserialize)]
struct TentRow {
    id: f64,
    name: String,
    phone: String,
    brand: Option<String>,
    category: String,
    event_slug: String,
    event_title: Option<String>,
    tent_type: String,
    lang: String,
    status: String,
    note: Option<String>,
    created_at: String,
    updated_at: String,
    #[serde(default)]
    tent_name: Option<String>,
    #[serde(default)]
    services: String,
    #[serde(default)]
    vendor_note: Option<String>,
    #[serde(default)]
    quote_total: Option<f64>,
    #[serde(default)]
    quote_partial: f64,
    #[serde(default)]
    currency: Option<String>,
    #[serde(default)]
    days: Option<f64>,
}

fn tent_json(t: &TentRow) -> Value {
    json!({
        "id": t.id as i64, "name": t.name, "phone": t.phone, "brand": t.brand, "category": t.category,
        "eventSlug": t.event_slug, "eventTitle": t.event_title.clone().unwrap_or_else(|| t.event_slug.clone()),
        "tentType": t.tent_type, "tentName": t.tent_name.clone().unwrap_or_else(|| tent_label(&t.tent_type).to_string()),
        "lang": t.lang, "status": t.status, "note": t.note,
        "services": serde_json::from_str::<Value>(&t.services).unwrap_or(json!([])),
        "vendorNote": t.vendor_note,
        "quote": t.quote_total.map(|q| json!({ "total": q as i64, "partial": t.quote_partial != 0.0, "currency": t.currency, "days": t.days.map(|d| d as i64) })),
        "createdAt": t.created_at, "updatedAt": t.updated_at,
    })
}

const TENT_SELECT: &str = "SELECT t.*, e.title_en AS event_title, tt.name_en AS tent_name FROM tent_requests t LEFT JOIN events e ON e.slug = t.event_slug LEFT JOIN tent_types tt ON tt.id = t.tent_type_id";

#[worker::send]
pub async fn list_tents(State(state): State<AppState>, headers: HeaderMap) -> ApiResult {
    require_admin(&state, &headers, Some(Perm::Tents)).await?;
    let rows = db(&state)?
        .prepare(format!(
            "{TENT_SELECT} ORDER BY t.created_at DESC LIMIT 1000"
        ))
        .all()
        .await?
        .results::<TentRow>()?;
    Ok(ok_json(
        json!({ "requests": rows.iter().map(tent_json).collect::<Vec<_>>() }),
    ))
}

#[worker::send]
pub async fn update_tent(
    State(state): State<AppState>,
    Path(id): Path<i64>,
    uri: Uri,
    headers: HeaderMap,
    body: Bytes,
) -> ApiResult {
    require_same_origin(&uri, &headers)?;
    let user = require_admin(&state, &headers, Some(Perm::Tents)).await?;
    let body = read_json(&headers, &body)?;
    let status = one_of(&body, "status", &TENT_STATUSES)?;
    let note = text(&body, "note", 500, false)?;
    let d = db(&state)?;
    d.prepare("UPDATE tent_requests SET status = ?1, note = ?2, updated_at = datetime('now') WHERE id = ?3")
        .bind(&[status.as_str().into(), note.as_deref().map(JsValue::from).unwrap_or(JsValue::NULL), num(id)])?
        .run()
        .await?;
    let row = d
        .prepare(format!("{TENT_SELECT} WHERE t.id = ?1"))
        .bind(&[num(id)])?
        .first::<TentRow>(None)
        .await?
        .ok_or(ApiError::NotFound)?;
    audit(
        &state,
        &user,
        "tent.update",
        &format!("tent:{id}"),
        &format!("{} → {status}", row.name),
    )
    .await;
    Ok(ok_json(json!({ "ok": true, "request": tent_json(&row) })))
}

#[worker::send]
pub async fn delete_tent(
    State(state): State<AppState>,
    Path(id): Path<i64>,
    uri: Uri,
    headers: HeaderMap,
) -> ApiResult {
    require_same_origin(&uri, &headers)?;
    let user = require_admin(&state, &headers, Some(Perm::Tents)).await?;
    db(&state)?
        .prepare("DELETE FROM tent_requests WHERE id = ?1")
        .bind(&[num(id)])?
        .run()
        .await?;
    audit(&state, &user, "tent.delete", &format!("tent:{id}"), "").await;
    Ok(ok_json(json!({ "ok": true })))
}

/* ---------------- users & permissions ---------------- */

async fn user_by_id(state: &AppState, id: i64) -> ApiResult<User> {
    let row = db(state)?
        .prepare("SELECT * FROM users WHERE id = ?1")
        .bind(&[num(id)])?
        .first::<UserRow>(None)
        .await?
        .ok_or(ApiError::NotFound)?;
    Ok(row.to_user(&super_emails(state)))
}

#[worker::send]
pub async fn list_users(
    State(state): State<AppState>,
    headers: HeaderMap,
    Query(q): Query<HashMap<String, String>>,
) -> ApiResult {
    let admins = q.get("kind").map(String::as_str) == Some("admins");
    require_admin(
        &state,
        &headers,
        Some(if admins { Perm::Admins } else { Perm::Members }),
    )
    .await?;
    let rows = db(&state)?
        .prepare("SELECT * FROM users ORDER BY created_at DESC LIMIT 5000")
        .all()
        .await?
        .results::<UserRow>()?;
    let supers = super_emails(&state);
    let users: Vec<User> = rows
        .iter()
        .map(|r| r.to_user(&supers))
        .filter(|u| u.is_admin == admins)
        .collect();
    Ok(ok_json(json!({ "users": users })))
}

struct PermsInput {
    is_admin: bool,
    events: bool,
    tents: bool,
    members: bool,
    admins: bool,
}

fn perms_input(body: &Value, current: Option<&User>) -> PermsInput {
    let p = body.get("perms").cloned().unwrap_or(json!({}));
    let get = |k: &str, cur: bool| p.get(k).and_then(Value::as_bool).unwrap_or(cur);
    let is_admin = boolean(body, "isAdmin").unwrap_or(current.is_some_and(|u| u.is_admin));
    let c = current.map(|u| u.perms).unwrap_or_default();
    let mut out = PermsInput {
        is_admin,
        events: get("events", c.events),
        tents: get("tents", c.tents),
        members: get("members", c.members),
        admins: get("admins", c.admins),
    };
    if !out.is_admin {
        out = PermsInput {
            is_admin: false,
            events: false,
            tents: false,
            members: false,
            admins: false,
        };
    }
    out
}

#[worker::send]
pub async fn create_user(
    State(state): State<AppState>,
    uri: Uri,
    headers: HeaderMap,
    body: Bytes,
) -> ApiResult {
    require_same_origin(&uri, &headers)?;
    let actor = require_admin(&state, &headers, Some(Perm::Admins)).await?;
    let body = read_json(&headers, &body)?;
    let name = required(&body, "name", 80)?;
    let email = required(&body, "email", 160)?.to_lowercase();
    if !is_email(&email) {
        return Err(bad("Please enter a valid email"));
    }
    let phone = match text(&body, "phone", 40, false)? {
        Some(p) => Some(normalize_phone(&p).ok_or_else(|| bad(PHONE_ERROR))?),
        None => None,
    };
    if !actor.is_super && super_emails(&state).iter().any(|s| s == &email) {
        return Err(ApiError::Forbidden(
            "This email belongs to a super admin. Only a super admin can add it.",
        ));
    }
    if scalar(
        &state,
        "SELECT COUNT(*) AS n FROM users WHERE email = ?1",
        &[email.as_str().into()],
    )
    .await?
        > 0.0
    {
        return Err(ApiError::Conflict(
            "Someone already uses this email. Find them in Members to make them an admin.",
        ));
    }
    let p = perms_input(&body, None);
    let (password, hash) = new_password_hash(&state).await?;
    db(&state)?
        .prepare("INSERT INTO users (email, phone, name, password_hash, is_admin, can_manage_events, can_manage_tents, can_view_members, can_manage_admins, source) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, 'admin')")
        .bind(&[
            email.as_str().into(),
            phone.as_deref().map(JsValue::from).unwrap_or(JsValue::NULL),
            name.as_str().into(),
            hash.as_str().into(),
            b(p.is_admin).into(),
            b(p.events).into(),
            b(p.tents).into(),
            b(p.members).into(),
            b(p.admins).into(),
        ])?
        .run()
        .await?;
    let id = scalar(
        &state,
        "SELECT id AS n FROM users WHERE email = ?1",
        &[email.as_str().into()],
    )
    .await? as i64;
    let user = user_by_id(&state, id).await?;
    audit(
        &state,
        &actor,
        "user.create",
        &format!("user:{email}"),
        if p.is_admin { "admin" } else { "member" },
    )
    .await;
    Ok((
        StatusCode::CREATED,
        axum::Json(json!({ "ok": true, "user": user, "password": password })),
    )
        .into_response())
}

#[worker::send]
pub async fn update_user(
    State(state): State<AppState>,
    Path(id): Path<i64>,
    uri: Uri,
    headers: HeaderMap,
    body: Bytes,
) -> ApiResult {
    require_same_origin(&uri, &headers)?;
    let actor = require_admin(&state, &headers, Some(Perm::Admins)).await?;
    let target = user_by_id(&state, id).await?;
    let body = read_json(&headers, &body)?;
    let touches_access = body.get("isAdmin").is_some()
        || body.get("perms").is_some()
        || body.get("disabled").is_some();
    if target.is_super && (touches_access || !actor.is_super) {
        return Err(ApiError::Forbidden("Super admins always keep full access"));
    }
    if target.id == actor.id && touches_access {
        return Err(ApiError::Forbidden(
            "You can't change your own access. Ask another admin.",
        ));
    }
    let name = text(&body, "name", 80, false)?.unwrap_or(target.name.clone());
    let phone = match text(&body, "phone", 40, false)? {
        Some(p) => Some(normalize_phone(&p).ok_or_else(|| bad(PHONE_ERROR))?),
        None if body.get("phone").is_some() => None,
        None => target.phone.clone(),
    };
    let d = db(&state)?;
    if target.is_super {
        // A super's access comes from the SUPER_ADMIN_EMAILS secret, so only their
        // name and phone are stored here (their permission columns stay as they are).
        d.prepare(
            "UPDATE users SET name = ?1, phone = ?2, updated_at = datetime('now') WHERE id = ?3",
        )
        .bind(&[
            name.as_str().into(),
            phone.as_deref().map(JsValue::from).unwrap_or(JsValue::NULL),
            num(id),
        ])?
        .run()
        .await?;
    } else {
        let p = perms_input(&body, Some(&target));
        let disabled = boolean(&body, "disabled").unwrap_or(target.disabled);
        d.prepare("UPDATE users SET name = ?1, phone = ?2, is_admin = ?3, can_manage_events = ?4, can_manage_tents = ?5, can_view_members = ?6, can_manage_admins = ?7, disabled = ?8, updated_at = datetime('now') WHERE id = ?9")
            .bind(&[
                name.as_str().into(),
                phone.as_deref().map(JsValue::from).unwrap_or(JsValue::NULL),
                b(p.is_admin).into(),
                b(p.events).into(),
                b(p.tents).into(),
                b(p.members).into(),
                b(p.admins).into(),
                b(disabled).into(),
                num(id),
            ])?
            .run()
            .await?;
        // Promoting an account whose email was never confirmed: whoever registered it
        // may not own the email, so its password and sessions go (the dialog then
        // generates a fresh password for the new admin).
        let promoted_unverified = p.is_admin && !target.is_admin && !target.email_verified;
        if promoted_unverified {
            d.prepare("UPDATE users SET password_hash = NULL WHERE id = ?1")
                .bind(&[num(id)])?
                .run()
                .await?;
        }
        if disabled || promoted_unverified {
            d.prepare("DELETE FROM sessions WHERE user_id = ?1")
                .bind(&[num(id)])?
                .run()
                .await?;
        }
    }
    let updated = user_by_id(&state, id).await?;
    let detail = format!(
        "admin={} events={} tents={} members={} admins={} disabled={}",
        updated.is_admin,
        updated.perms.events,
        updated.perms.tents,
        updated.perms.members,
        updated.perms.admins,
        updated.disabled
    );
    audit(
        &state,
        &actor,
        "user.update",
        &format!(
            "user:{}",
            target.email.clone().unwrap_or(target.name.clone())
        ),
        &detail,
    )
    .await;
    Ok(ok_json(json!({ "ok": true, "user": updated })))
}

#[worker::send]
pub async fn reset_password(
    State(state): State<AppState>,
    Path(id): Path<i64>,
    uri: Uri,
    headers: HeaderMap,
) -> ApiResult {
    require_same_origin(&uri, &headers)?;
    let actor = require_admin(&state, &headers, Some(Perm::Admins)).await?;
    let target = user_by_id(&state, id).await?;
    if target.is_super && !actor.is_super {
        return Err(ApiError::Forbidden(
            "Only a super admin can reset a super admin's password",
        ));
    }
    if target.email.is_none() {
        return Err(bad(
            "Add an email to this person first: passwords sign in with an email",
        ));
    }
    let (password, hash) = new_password_hash(&state).await?;
    let d = db(&state)?;
    d.prepare("UPDATE users SET password_hash = ?1, updated_at = datetime('now') WHERE id = ?2")
        .bind(&[hash.as_str().into(), num(id)])?
        .run()
        .await?;
    d.prepare("DELETE FROM sessions WHERE user_id = ?1")
        .bind(&[num(id)])?
        .run()
        .await?;
    audit(
        &state,
        &actor,
        "user.password.reset",
        &format!("user:{}", target.email.clone().unwrap_or_default()),
        "",
    )
    .await;
    Ok(ok_json(json!({ "ok": true, "password": password })))
}

#[worker::send]
pub async fn delete_user(
    State(state): State<AppState>,
    Path(id): Path<i64>,
    uri: Uri,
    headers: HeaderMap,
) -> ApiResult {
    require_same_origin(&uri, &headers)?;
    let actor = require_admin(&state, &headers, None).await?;
    let target = user_by_id(&state, id).await?;
    if target.is_super {
        return Err(ApiError::Forbidden("Super admins can't be deleted"));
    }
    if target.id == actor.id {
        return Err(ApiError::Forbidden(
            "You can't delete your own account here",
        ));
    }
    let needed = if target.is_admin {
        Perm::Admins
    } else {
        Perm::Members
    };
    if !actor.can(needed) {
        return Err(ApiError::Forbidden("You don't have permission for this"));
    }
    db(&state)?
        .prepare("DELETE FROM users WHERE id = ?1")
        .bind(&[num(id)])?
        .run()
        .await?;
    audit(
        &state,
        &actor,
        "user.delete",
        &format!(
            "user:{}",
            target.email.clone().unwrap_or(target.name.clone())
        ),
        "",
    )
    .await;
    Ok(ok_json(json!({ "ok": true })))
}

/* ---------------- audit log ---------------- */

#[worker::send]
pub async fn audit_log(State(state): State<AppState>, headers: HeaderMap) -> ApiResult {
    require_admin(&state, &headers, Some(Perm::Admins)).await?;
    let rows = db(&state)?.prepare("SELECT id, user_email AS who, action, target, detail, created_at AS at FROM audit_log ORDER BY id DESC LIMIT 300").all().await?.results::<Value>()?;
    Ok(ok_json(json!({ "entries": rows })))
}

/* ---------------- CSV exports ---------------- */

fn csv(filename: &'static str, rows: Vec<Vec<String>>) -> Response {
    let mut body = String::from("\u{feff}");
    body.push_str(
        &rows
            .iter()
            .map(|r| r.iter().map(|c| csv_cell(c)).collect::<Vec<_>>().join(","))
            .collect::<Vec<_>>()
            .join("\r\n"),
    );
    (
        StatusCode::OK,
        [
            (header::CONTENT_TYPE, "text/csv; charset=utf-8".to_string()),
            (
                header::CONTENT_DISPOSITION,
                format!("attachment; filename=\"{filename}\""),
            ),
            (header::CACHE_CONTROL, "no-store".to_string()),
        ],
        body,
    )
        .into_response()
}

#[worker::send]
pub async fn export(
    State(state): State<AppState>,
    Path(file): Path<String>,
    headers: HeaderMap,
) -> ApiResult {
    match file.as_str() {
        "tent-requests.csv" => {
            require_admin(&state, &headers, Some(Perm::Tents)).await?;
            let rows = db(&state)?
                .prepare(format!("{TENT_SELECT} ORDER BY t.created_at DESC"))
                .all()
                .await?
                .results::<TentRow>()?;
            let mut out = vec![
                [
                    "id",
                    "received_beirut",
                    "status",
                    "name",
                    "phone",
                    "brand",
                    "sells",
                    "festival",
                    "tent",
                    "services",
                    "vendor_request",
                    "quote",
                    "currency",
                    "language",
                    "note",
                ]
                .map(String::from)
                .to_vec(),
            ];
            out.extend(rows.into_iter().map(|r| {
                vec![
                    (r.id as i64).to_string(),
                    beirut_short(&r.created_at),
                    label(&r.status).to_string(),
                    r.name,
                    r.phone,
                    r.brand.unwrap_or_default(),
                    label(&r.category).to_string(),
                    r.event_title.unwrap_or(r.event_slug),
                    r.tent_name
                        .clone()
                        .unwrap_or_else(|| tent_label(&r.tent_type).to_string()),
                    serde_json::from_str::<Vec<Value>>(&r.services)
                        .unwrap_or_default()
                        .iter()
                        .map(|s| {
                            let name = s["name"]["en"].as_str().unwrap_or("");
                            match s["qty"].as_i64() {
                                Some(q) if q > 1 => format!("{name} ×{q}"),
                                _ => name.to_string(),
                            }
                        })
                        .collect::<Vec<_>>()
                        .join(", "),
                    r.vendor_note.unwrap_or_default(),
                    r.quote_total
                        .map(|q| {
                            format!(
                                "{:.2}{}",
                                q / 100.0,
                                if r.quote_partial != 0.0 {
                                    " + on request"
                                } else {
                                    ""
                                }
                            )
                        })
                        .unwrap_or_default(),
                    r.currency.unwrap_or_default(),
                    r.lang,
                    r.note.unwrap_or_default(),
                ]
            }));
            Ok(csv("arys-tent-requests.csv", out))
        }
        "members.csv" => {
            require_admin(&state, &headers, Some(Perm::Members)).await?;
            let rows = db(&state)?
                .prepare("SELECT * FROM users WHERE is_admin = 0 ORDER BY created_at DESC")
                .all()
                .await?
                .results::<UserRow>()?;
            let mut out = vec![
                [
                    "id",
                    "joined_beirut",
                    "name",
                    "email",
                    "phone",
                    "interests",
                    "language",
                    "has_account",
                ]
                .map(String::from)
                .to_vec(),
            ];
            out.extend(rows.into_iter().map(|r| {
                vec![
                    (r.id as i64).to_string(),
                    beirut_short(&r.created_at),
                    r.name,
                    r.email.unwrap_or_default(),
                    r.phone.unwrap_or_default(),
                    json_strings(&r.interests)
                        .iter()
                        .map(|i| label(i).to_string())
                        .collect::<Vec<_>>()
                        .join(", "),
                    r.lang,
                    if r.password_hash.is_some() {
                        "yes".into()
                    } else {
                        "no".into()
                    },
                ]
            }));
            Ok(csv("arys-members.csv", out))
        }
        _ => Err(ApiError::NotFound),
    }
}
