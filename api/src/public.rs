//! Public endpoints used by the website.
//!
//!   GET  /api/health          status check (also used by uptime monitoring)
//!   GET  /api/events          published festivals with photos
//!   GET  /api/img/{key}       a festival photo
//!   POST /api/signups         "Join the ARYS family" (creates a member account)
//!   POST /api/tent-requests   vendor tent request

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
use crate::data::{CATEGORY_IDS, INTEREST_IDS, TENT_TYPE_IDS};
use crate::error::{ApiError, ApiResult, bad, created, ok_json};
use crate::input::{
    check_form_origin, cors_headers, id_list, ip_hash, is_bot, lang, one_of, read_json, required,
    text,
};
use crate::util::{flag, is_email, json_strings, normalize_phone, PHONE_ERROR};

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

pub fn event_json(e: &EventRow, images: &[&ImageRow]) -> Value {
    let cover = e
        .cover_image_id
        .and_then(|id| images.iter().find(|i| i.id == id))
        .or(images.first())
        .map(|i| image_json(i));
    json!({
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
    })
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
    Ok(events
        .iter()
        .map(|e| {
            let mine: Vec<&ImageRow> = images.iter().filter(|i| i.event_id == e.id).collect();
            event_json(e, &mine)
        })
        .collect())
}

/// GET /api/events
#[worker::send]
pub async fn events(State(state): State<AppState>) -> ApiResult {
    let list = load_events(&state, false).await?;
    let mut res = axum::Json(json!({ "events": list })).into_response();
    res.headers_mut().insert(
        header::CACHE_CONTROL,
        HeaderValue::from_static("no-cache"),
    );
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
pub async fn health(State(state): State<AppState>) -> ApiResult {
    let up = state
        .env
        .d1("DB")?
        .prepare("SELECT 1 AS up")
        .first::<f64>(Some("up"))
        .await?;
    Ok(ok_json(json!({ "ok": true, "db": up == Some(1.0) })))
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
        let tent_type = one_of(&body, "tentType", &TENT_TYPE_IDS)?;
        let event_slug = required(&body, "eventSlug", 80)?;
        let db = state.env.d1("DB")?;
        let known = db.prepare("SELECT COUNT(*) AS n FROM events WHERE slug = ?1 AND published = 1").bind(&[event_slug.as_str().into()])?.first::<f64>(Some("n")).await?;
        if known.unwrap_or(0.0) == 0.0 {
            return Err(bad("eventSlug is not valid"));
        }
        let hash = ip_hash(&state, &headers);
        if too_many_recent(&state, "SELECT COUNT(*) AS n FROM tent_requests WHERE ip_hash = ?1 AND created_at > datetime('now', '-10 minutes')", &hash).await? {
            return Err(ApiError::TooMany);
        }
        db.prepare("INSERT INTO tent_requests (name, phone, brand, category, event_slug, tent_type, lang, ip_hash) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)")
            .bind(&[
                name.as_str().into(),
                phone.as_str().into(),
                brand.as_deref().map(JsValue::from).unwrap_or(JsValue::NULL),
                category.as_str().into(),
                event_slug.as_str().into(),
                tent_type.as_str().into(),
                lang(&body).into(),
                hash.as_str().into(),
            ])?
            .run()
            .await?;
        Ok(created())
    }
    .await;
    with_cors(&state, &uri, &headers, result)
}
