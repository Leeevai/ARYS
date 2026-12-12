//! Public endpoints used by the website.
//!
//!   GET  /api/health          status check (also used by uptime monitoring)
//!   GET  /api/events          published festivals with photos
//!   GET  /api/img/{key}       a festival photo
//!   POST /api/signups         "Join the ARYS family" (creates a member account)
//!   POST /api/tent-requests   vendor tent request (tent type, services, quote, capacity)

use axum::{
    body::{Body, Bytes},
    extract::{Path, State},
    http::{HeaderMap, HeaderValue, StatusCode, Uri, header},
    response::{IntoResponse, Response},
};
use serde::Deserialize;
use serde_json::{Value, json};
use worker::wasm_bindgen::JsValue;

use crate::AppState;
use crate::catalog::{Catalog, QuoteLine, load_catalog, quote, theme_or_default};
use crate::data::{CATEGORY_IDS, INTEREST_IDS};
use crate::error::{ApiError, ApiResult, bad, created, ok_json};
use crate::input::{
    check_form_origin, cors_headers, id_list, int_opt, ip_hash, is_bot, lang, one_of, read_json,
    required, text, text_block,
};
use crate::util::{
    PHONE_ERROR, b, festival_days, flag, is_email, json_strings, normalize_phone, now_ms, parse_ms,
};

/* ---------------- events ---------------- */

#[derive(Deserialize)]
pub struct EventRow {
    pub id: f64,
    pub slug: String,
    pub season: String,
    pub title_en: String,
    pub title_ar: String,
    pub tagline_en: String,
    pub tagline_ar: String,
    pub hours_en: String,
    pub hours_ar: String,
    pub venue_en: String,
    pub venue_ar: String,
    pub city_en: String,
    pub city_ar: String,
    pub maps_query: String,
    pub highlights_en: String,
    pub highlights_ar: String,
    pub tags: String,
    pub vendors: String,
    pub start_at: String,
    pub end_at: String,
    pub published: f64,
    pub cover_image_id: Option<f64>,
    pub updated_at: String,
    #[serde(default)]
    pub theme: String,
    #[serde(default)]
    pub entry_en: String,
    #[serde(default)]
    pub entry_ar: String,
    #[serde(default)]
    pub amenities: String,
    #[serde(default)]
    pub program: String,
    #[serde(default)]
    pub vendor_info_en: String,
    #[serde(default)]
    pub vendor_info_ar: String,
    #[serde(default)]
    pub link_url: String,
    #[serde(default)]
    pub contact_phone: String,
    #[serde(default = "one")]
    pub show_prices: f64,
    #[serde(default)]
    pub requests_close_at: Option<String>,
}

fn one() -> f64 {
    1.0
}

impl EventRow {
    /// Vendors can ask for a tent: marked open, not ended, before the deadline.
    pub fn requests_open(&self) -> bool {
        let now = now_ms();
        self.vendors == "open"
            && parse_ms(&self.end_at) > now
            && self
                .requests_close_at
                .as_deref()
                .is_none_or(|c| parse_ms(c) > now)
    }
}

#[derive(Deserialize)]
pub struct ImageRow {
    pub id: f64,
    pub event_id: f64,
    pub key: String,
    pub width: Option<f64>,
    pub height: Option<f64>,
    pub bytes: f64,
    pub alt: String,
}

fn image_json(i: &ImageRow) -> Value {
    json!({ "id": i.id as i64, "url": format!("/api/img/{}", i.key), "w": i.width.map(|v| v as i64), "h": i.height.map(|v| v as i64), "alt": i.alt, "bytes": i.bytes as i64 })
}

pub fn event_json(e: &EventRow, images: &[&ImageRow], catalog: &Catalog, admin: bool) -> Value {
    let pricing = catalog.settings.pricing_enabled && flag(e.show_prices);
    let (tents, services) = catalog.public_offers_json(e.id, &e.slug, pricing);
    let cover = e
        .cover_image_id
        .and_then(|id| images.iter().find(|i| i.id == id))
        .or(images.first())
        .map(|i| image_json(i));
    let mut v = json!({
        "id": e.id as i64,
        "slug": e.slug,
        "season": e.season,
        "title": { "en": e.title_en, "ar": e.title_ar },
        "tagline": { "en": e.tagline_en, "ar": e.tagline_ar },
        "hours": { "en": e.hours_en, "ar": e.hours_ar },
        "venue": { "en": e.venue_en, "ar": e.venue_ar },
        "city": { "en": e.city_en, "ar": e.city_ar },
        "mapsQuery": e.maps_query,
        "highlights": { "en": json_strings(&e.highlights_en), "ar": json_strings(&e.highlights_ar) },
        "tags": json_strings(&e.tags),
        "vendors": e.vendors,
        "start": e.start_at,
        "end": e.end_at,
        "published": flag(e.published),
        "cover": cover,
        "images": images.iter().map(|i| image_json(i)).collect::<Vec<_>>(),
        "updatedAt": e.updated_at,
        "theme": theme_or_default(&e.theme, &e.season),
        "entry": { "en": e.entry_en, "ar": e.entry_ar },
        "amenities": json_strings(&e.amenities),
        "program": serde_json::from_str::<Value>(&e.program).unwrap_or(json!([])),
        "vendorInfo": { "en": e.vendor_info_en, "ar": e.vendor_info_ar },
        "link": e.link_url,
        "contactPhone": e.contact_phone,
        "requestsCloseAt": e.requests_close_at,
        "requestsOpen": e.requests_open(),
        "showPrices": pricing,
        "days": festival_days(&e.start_at, &e.end_at),
        "tents": tents,
        "services": services,
    });
    if admin {
        let (offers, service_offers) = catalog.admin_offers_json(e.id, &e.slug);
        v["pricesOn"] = json!(flag(e.show_prices));
        v["offers"] = offers;
        v["serviceOffers"] = service_offers;
    }
    v
}

pub async fn load_events(state: &AppState, include_unpublished: bool) -> ApiResult<Vec<Value>> {
    let db = state.env.d1("DB")?;
    let filter = if include_unpublished {
        ""
    } else {
        "WHERE published = 1"
    };
    let res = db
        .batch(vec![
            db.prepare(format!("SELECT * FROM events {filter} ORDER BY datetime(start_at)")),
            db.prepare("SELECT id, event_id, key, width, height, bytes, alt FROM event_images ORDER BY sort, id"),
        ])
        .await?;
    let events = res[0].results::<EventRow>()?;
    let images = res[1].results::<ImageRow>()?;
    let catalog = load_catalog(state).await?;
    Ok(events
        .iter()
        .map(|e| {
            let mine: Vec<&ImageRow> = images.iter().filter(|i| i.event_id == e.id).collect();
            event_json(e, &mine, &catalog, include_unpublished)
        })
        .collect())
}

/// GET /api/events
#[worker::send]
pub async fn events(State(state): State<AppState>) -> ApiResult {
    let list = load_events(&state, false).await?;
    let c = load_catalog(&state).await?;
    let mut res = axum::Json(json!({
        "events": list,
        "pricing": { "enabled": c.settings.pricing_enabled, "currency": c.settings.currency },
    }))
    .into_response();
    res.headers_mut()
        .insert(header::CACHE_CONTROL, HeaderValue::from_static("no-cache"));
    Ok(res)
}

#[derive(Deserialize)]
struct ImgMeta {
    mime: String,
}

/// GET /api/img/{key}
#[worker::send]
pub async fn image(State(state): State<AppState>, Path(key): Path<String>) -> ApiResult {
    if key.is_empty()
        || key.len() > 64
        || !key
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_')
    {
        return Err(ApiError::NotFound);
    }
    let (bytes, meta) = state
        .env
        .kv("IMAGES")?
        .get(&key)
        .cache_ttl(86_400)
        .bytes_with_metadata::<ImgMeta>()
        .await?;
    let Some(bytes) = bytes else {
        return Err(ApiError::NotFound);
    };
    let mime = meta
        .map(|m| m.mime)
        .unwrap_or_else(|| "application/octet-stream".into());
    let mut res = (StatusCode::OK, Body::from(bytes)).into_response();
    let h = res.headers_mut();
    h.insert(
        header::CONTENT_TYPE,
        HeaderValue::from_str(&mime).unwrap_or(HeaderValue::from_static("image/webp")),
    );
    h.insert(
        header::CACHE_CONTROL,
        HeaderValue::from_static("public, max-age=31536000, immutable"),
    );
    h.insert(
        "x-content-type-options",
        HeaderValue::from_static("nosniff"),
    );
    Ok(res)
}

/* ---------------- misc ---------------- */

/// GET /api/health
#[worker::send]
/// Healthy = the database answers and has every migration this code expects.
/// Anything else is a 503, which the deploy smoke test and the uptime check catch.
pub async fn health(State(state): State<AppState>) -> ApiResult {
    let expected = env!("LATEST_MIGRATION");
    let db = state.env.d1("DB")?;
    let applied = db
        .prepare("SELECT name FROM d1_migrations ORDER BY id DESC LIMIT 1")
        .first::<String>(Some("name"))
        .await
        .ok()
        .flatten();
    let schema_ok = applied.as_deref() == Some(expected);
    let body = json!({ "ok": schema_ok, "db": applied.is_some(), "schema": applied, "expected": expected });
    if schema_ok {
        Ok(ok_json(body))
    } else {
        Ok((StatusCode::SERVICE_UNAVAILABLE, axum::Json(body)).into_response())
    }
}

pub async fn preflight(State(state): State<AppState>, uri: Uri, headers: HeaderMap) -> Response {
    let mut res = StatusCode::NO_CONTENT.into_response();
    for (k, v) in cors_headers(&state, &uri, &headers) {
        res.headers_mut().insert(k, v);
    }
    res
}

pub async fn not_found() -> ApiError {
    ApiError::NotFound
}

fn with_cors(state: &AppState, uri: &Uri, headers: &HeaderMap, result: ApiResult) -> Response {
    let mut res = result.into_response();
    for (k, v) in cors_headers(state, uri, headers) {
        res.headers_mut().insert(k, v);
    }
    res
}

async fn too_many_recent(state: &AppState, sql: &str, hash: &str) -> ApiResult<bool> {
    let n = state
        .env
        .d1("DB")?
        .prepare(sql)
        .bind(&[hash.into()])?
        .first::<f64>(Some("n"))
        .await?;
    Ok(n.unwrap_or(0.0) >= 5.0)
}

/* ---------------- forms ---------------- */

/// POST /api/signups: name + phone or email + interests. Creates a member account
/// (without a password); repeat sign-ups with the same contact are ignored.
#[worker::send]
pub async fn signups(
    State(state): State<AppState>,
    uri: Uri,
    headers: HeaderMap,
    body: Bytes,
) -> Response {
    let result = async {
        check_form_origin(&state, &uri, &headers)?;
        let body = read_json(&headers, &body)?;
        if is_bot(&body) {
            return Ok(created());
        }
        let name = required(&body, "name", 80)?;
        let contact = required(&body, "contact", 120)?;
        let (email, phone) = if is_email(&contact) {
            (Some(contact.to_lowercase()), None)
        } else if let Some(p) = normalize_phone(&contact) {
            (None, Some(p))
        } else if contact.contains('@') {
            return Err(bad("Please enter a valid email"));
        } else {
            return Err(bad(PHONE_ERROR));
        };
        let interests = id_list(&body, "interests", &INTEREST_IDS);
        let hash = ip_hash(&state, &headers);
        if too_many_recent(&state, "SELECT COUNT(*) AS n FROM users WHERE ip_hash = ?1 AND created_at > datetime('now', '-10 minutes')", &hash).await? {
            return Err(ApiError::TooMany);
        }
        let db = state.env.d1("DB")?;
        let exists = match (&email, &phone) {
            (Some(e), _) => db.prepare("SELECT COUNT(*) AS n FROM users WHERE email = ?1").bind(&[e.as_str().into()])?,
            (_, Some(p)) => db.prepare("SELECT COUNT(*) AS n FROM users WHERE phone = ?1").bind(&[p.as_str().into()])?,
            _ => unreachable!(),
        }
        .first::<f64>(Some("n"))
        .await?
        .unwrap_or(0.0)
            > 0.0;
        if !exists {
            db.prepare("INSERT INTO users (email, phone, name, interests, lang, source, ip_hash) VALUES (?1, ?2, ?3, ?4, ?5, 'join', ?6)")
                .bind(&[
                    email.as_deref().map(JsValue::from).unwrap_or(JsValue::NULL),
                    phone.as_deref().map(JsValue::from).unwrap_or(JsValue::NULL),
                    name.as_str().into(),
                    serde_json::to_string(&interests).unwrap_or_else(|_| "[]".into()).as_str().into(),
                    lang(&body).into(),
                    hash.as_str().into(),
                ])?
                .run()
                .await?;
        }
        Ok(created())
    }
    .await;
    with_cors(&state, &uri, &headers, result)
}

/// POST /api/tent-requests
#[worker::send]
pub async fn tent_requests(
    State(state): State<AppState>,
    uri: Uri,
    headers: HeaderMap,
    body: Bytes,
) -> Response {
    let result = async {
        check_form_origin(&state, &uri, &headers)?;
        let body = read_json(&headers, &body)?;
        if is_bot(&body) {
            return Ok(created());
        }
        let name = required(&body, "name", 80)?;
        let phone = normalize_phone(&required(&body, "phone", 40)?).ok_or_else(|| bad(PHONE_ERROR))?;
        let brand = text(&body, "brand", 100, false)?;
        let category = one_of(&body, "category", &CATEGORY_IDS)?;
        let tent_key = required(&body, "tentType", 60)?;
        let event_slug = required(&body, "eventSlug", 80)?;
        let vendor_note = text_block(&body, "note", 600, false)?;
        let db = state.env.d1("DB")?;
        let Some(ev) = db
            .prepare("SELECT * FROM events WHERE slug = ?1 AND published = 1")
            .bind(&[event_slug.as_str().into()])?
            .first::<EventRow>(None)
            .await?
        else {
            return Err(bad("eventSlug is not valid"));
        };
        if !ev.requests_open() {
            return Err(ApiError::Conflict("Tent requests for this festival are closed"));
        }
        let hash = ip_hash(&state, &headers);
        if too_many_recent(&state, "SELECT COUNT(*) AS n FROM tent_requests WHERE ip_hash = ?1 AND created_at > datetime('now', '-10 minutes')", &hash).await? {
            return Err(ApiError::TooMany);
        }
        let catalog = load_catalog(&state).await?;
        let offers = catalog.offers(ev.id, &ev.slug);
        let Some(offer) = offers.iter().find(|o| o.tent.key == tent_key) else {
            return Err(bad("This tent type isn't offered at this festival"));
        };
        if offer.left() == Some(0) {
            return Err(ApiError::Conflict("Sorry, this tent type is fully booked"));
        }
        // extra services: offered here, fit this tent, quantity within limits
        let service_offers = catalog.service_offers(ev.id);
        let mut lines = vec![QuoteLine {
            key: offer.tent.key.clone(),
            qty: 1,
            unit_price: offer.price,
            unit: offer.tent.price_unit.clone(),
        }];
        let mut chosen: Vec<Value> = vec![];
        match body.get("services") {
            None | Some(Value::Null) => {}
            Some(Value::Array(items)) if items.len() <= 30 => {
                for it in items {
                    let key = it.get("key").and_then(Value::as_str).unwrap_or("");
                    let Some(so) = service_offers.iter().find(|s| s.service.key == key) else {
                        return Err(bad("A chosen service isn't offered at this festival"));
                    };
                    if !so.fits(&offer.tent.key) {
                        return Err(bad(format!("{} isn't available for this tent type", so.service.name_en)));
                    }
                    if chosen.iter().any(|c| c["key"] == key) {
                        continue;
                    }
                    let qty = int_opt(it, "qty", 1, so.service.max_qty as i64)?.unwrap_or(1);
                    chosen.push(json!({ "key": key, "name": { "en": so.service.name_en, "ar": so.service.name_ar }, "qty": qty, "price": so.price, "unit": so.service.price_unit }));
                    lines.push(QuoteLine { key: key.to_string(), qty, unit_price: so.price, unit: so.service.price_unit.clone() });
                }
            }
            _ => return Err(bad("services must be a short list")),
        }
        let priced = catalog.settings.pricing_enabled && flag(ev.show_prices);
        let q = quote(lines, festival_days(&ev.start_at, &ev.end_at));
        let none = JsValue::NULL;
        // Insert only while there's room: the count and the insert are one statement,
        // so two vendors can't take the last spot at the same time.
        let id = db
            .prepare("INSERT INTO tent_requests (name, phone, brand, category, event_slug, tent_type, lang, ip_hash, tent_type_id, services, vendor_note, quote_total, quote_partial, currency, days) SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15 WHERE ?16 IS NULL OR (SELECT COUNT(*) FROM tent_requests WHERE event_slug = ?5 AND tent_type_id = ?9 AND status != 'declined') < ?16 RETURNING id")
            .bind(&[
                name.as_str().into(),
                phone.as_str().into(),
                brand.as_deref().map(JsValue::from).unwrap_or(none.clone()),
                category.as_str().into(),
                ev.slug.as_str().into(),
                offer.tent.key.as_str().into(),
                lang(&body).into(),
                hash.as_str().into(),
                JsValue::from_f64(offer.tent.id),
                serde_json::to_string(&chosen).unwrap_or_else(|_| "[]".into()).as_str().into(),
                vendor_note.as_deref().map(JsValue::from).unwrap_or(none.clone()),
                if priced { JsValue::from_f64(q.total as f64) } else { none.clone() },
                b(priced && q.partial).into(),
                if priced { JsValue::from(catalog.settings.currency.as_str()) } else { none.clone() },
                JsValue::from_f64(q.days as f64),
                offer.capacity.map(|c| JsValue::from_f64(c as f64)).unwrap_or(none),
            ])?
            .first::<f64>(Some("id"))
            .await?;
        let Some(id) = id else {
            return Err(ApiError::Conflict("Sorry, this tent type is fully booked"));
        };
        let quote_json = priced.then(|| json!({
            "total": q.total, "partial": q.partial, "currency": catalog.settings.currency, "days": q.days,
            "lines": q.lines.iter().map(|l| json!({ "key": l.key, "qty": l.qty, "unitPrice": l.unit_price, "unit": l.unit, "amount": l.amount(q.days) })).collect::<Vec<_>>(),
        }));
        Ok((StatusCode::CREATED, axum::Json(json!({ "ok": true, "id": id as i64, "quote": quote_json }))).into_response())
    }
    .await;
    with_cors(&state, &uri, &headers, result)
}
