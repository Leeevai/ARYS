//! Public JSON API used by the website's forms.
//!
//!   GET  /api/health         status check
//!   POST /api/signups        "Join the ARYS family"
//!   POST /api/tent-requests  vendor tent request

use axum::{
    body::Bytes,
    extract::State,
    http::{HeaderMap, HeaderValue, StatusCode, Uri, header},
    response::{IntoResponse, Response},
};
use serde_json::{Value, json};
use worker::wasm_bindgen::JsValue;

use crate::AppState;
use crate::data::{CATEGORY_IDS, INTEREST_IDS, TENT_TYPE_IDS, event};
use crate::util::{clean, is_email, is_phone, sha256_hex};

const MAX_BODY: usize = 4096;
const RATE_WINDOW: &str = "-10 minutes";
const RATE_MAX: f64 = 5.0;

/* ---------------- errors ---------------- */

pub enum ApiError {
    BadRequest(String),
    Forbidden,
    TooMany,
    Internal(String),
}

impl From<worker::Error> for ApiError {
    fn from(e: worker::Error) -> Self {
        ApiError::Internal(e.to_string())
    }
}

impl ApiError {
    fn into_parts(self) -> (StatusCode, String) {
        match self {
            ApiError::BadRequest(m) => (StatusCode::BAD_REQUEST, m),
            ApiError::Forbidden => (StatusCode::FORBIDDEN, "Origin not allowed".into()),
            ApiError::TooMany => (StatusCode::TOO_MANY_REQUESTS, "Too many requests".into()),
            ApiError::Internal(m) => {
                worker::console_error!("API error: {m}");
                (StatusCode::INTERNAL_SERVER_ERROR, "Server error".into())
            }
        }
    }
}

fn bad(msg: impl Into<String>) -> ApiError {
    ApiError::BadRequest(msg.into())
}

/* ---------------- origins & CORS ---------------- */

/// The Worker's own origin, e.g. https://arys.example.workers.dev
pub fn self_origin(uri: &Uri, headers: &HeaderMap) -> String {
    let host = uri
        .authority()
        .map(|a| a.to_string())
        .or_else(|| {
            headers
                .get(header::HOST)
                .and_then(|h| h.to_str().ok())
                .map(String::from)
        })
        .unwrap_or_default();
    let scheme = uri.scheme_str().unwrap_or(
        if host.starts_with("localhost") || host.starts_with("127.") {
            "http"
        } else {
            "https"
        },
    );
    format!("{scheme}://{host}")
}

fn allowed_origins(state: &AppState, uri: &Uri, headers: &HeaderMap) -> Vec<String> {
    let mut list = vec![
        self_origin(uri, headers),
        "http://localhost:5173".into(),
        "http://localhost:4173".into(),
    ];
    if let Ok(v) = state.env.var("ALLOWED_ORIGINS") {
        list.extend(
            v.to_string()
                .split(',')
                .map(|s| s.trim().to_string())
                .filter(|s| !s.is_empty()),
        );
    }
    list
}

fn request_origin(headers: &HeaderMap) -> Option<&str> {
    headers.get(header::ORIGIN).and_then(|v| v.to_str().ok())
}

fn cors(
    state: &AppState,
    uri: &Uri,
    headers: &HeaderMap,
) -> Vec<(header::HeaderName, HeaderValue)> {
    match request_origin(headers) {
        Some(origin)
            if allowed_origins(state, uri, headers)
                .iter()
                .any(|o| o == origin) =>
        {
            vec![
                (
                    header::ACCESS_CONTROL_ALLOW_ORIGIN,
                    HeaderValue::from_str(origin).unwrap_or(HeaderValue::from_static("null")),
                ),
                (
                    header::ACCESS_CONTROL_ALLOW_METHODS,
                    HeaderValue::from_static("GET, POST, OPTIONS"),
                ),
                (
                    header::ACCESS_CONTROL_ALLOW_HEADERS,
                    HeaderValue::from_static("content-type"),
                ),
                (
                    header::ACCESS_CONTROL_MAX_AGE,
                    HeaderValue::from_static("86400"),
                ),
                (header::VARY, HeaderValue::from_static("Origin")),
            ]
        }
        _ => vec![],
    }
}

fn reply(
    status: StatusCode,
    body: Value,
    cors: Vec<(header::HeaderName, HeaderValue)>,
) -> Response {
    let mut res = (status, axum::Json(body)).into_response();
    let h = res.headers_mut();
    h.insert(header::CACHE_CONTROL, HeaderValue::from_static("no-store"));
    for (k, v) in cors {
        h.insert(k, v);
    }
    res
}

fn finish(
    result: Result<Response, ApiError>,
    cors: Vec<(header::HeaderName, HeaderValue)>,
) -> Response {
    match result {
        Ok(r) => r,
        Err(e) => {
            let (status, msg) = e.into_parts();
            reply(status, json!({ "ok": false, "error": msg }), cors)
        }
    }
}

/* ---------------- input helpers ---------------- */

fn read_json(headers: &HeaderMap, body: &Bytes) -> Result<Value, ApiError> {
    let ctype = headers
        .get(header::CONTENT_TYPE)
        .and_then(|v| v.to_str().ok())
        .unwrap_or("");
    if !ctype.contains("application/json") {
        return Err(bad("Send JSON"));
    }
    if body.len() > MAX_BODY {
        return Err(bad("Request is too large"));
    }
    match serde_json::from_slice::<Value>(body) {
        Ok(v @ Value::Object(_)) => Ok(v),
        _ => Err(bad("Invalid JSON")),
    }
}

/// Required (or optional) text field, cleaned and length-checked.
fn text(body: &Value, field: &str, max: usize, required: bool) -> Result<Option<String>, ApiError> {
    match body.get(field) {
        None | Some(Value::Null) => {
            if required {
                Err(bad(format!("{field} is required")))
            } else {
                Ok(None)
            }
        }
        Some(Value::String(s)) => {
            let s = clean(s);
            if s.is_empty() {
                return if required {
                    Err(bad(format!("{field} is required")))
                } else {
                    Ok(None)
                };
            }
            if s.chars().count() > max {
                return Err(bad(format!("{field} is too long")));
            }
            Ok(Some(s))
        }
        _ => Err(bad(format!("{field} must be text"))),
    }
}

fn one_of(body: &Value, field: &str, allowed: &[&str]) -> Result<String, ApiError> {
    match body.get(field).and_then(Value::as_str) {
        Some(v) if allowed.contains(&v) => Ok(v.to_string()),
        _ => Err(bad(format!("{field} is not valid"))),
    }
}

fn lang(body: &Value) -> &'static str {
    if body.get("lang").and_then(Value::as_str) == Some("ar") {
        "ar"
    } else {
        "en"
    }
}

/// Bots fill hidden fields; people don't see this one.
fn is_bot(body: &Value) -> bool {
    body.get("website")
        .and_then(Value::as_str)
        .is_some_and(|s| !s.is_empty())
}

fn ip_hash(state: &AppState, headers: &HeaderMap) -> String {
    let ip = headers
        .get("cf-connecting-ip")
        .and_then(|v| v.to_str().ok())
        .unwrap_or("unknown");
    let salt = state
        .env
        .secret("IP_SALT")
        .map(|s| s.to_string())
        .unwrap_or_else(|_| "arys".into());
    sha256_hex(&format!("{salt}:{ip}"))[..32].to_string()
}

async fn too_many_recent(state: &AppState, table: &str, hash: &str) -> Result<bool, ApiError> {
    let db = state.env.d1("DB")?;
    let sql = format!(
        "SELECT COUNT(*) AS n FROM {table} WHERE ip_hash = ?1 AND created_at > datetime('now', ?2)"
    );
    let n = db
        .prepare(sql)
        .bind(&[hash.into(), RATE_WINDOW.into()])?
        .first::<f64>(Some("n"))
        .await?;
    Ok(n.unwrap_or(0.0) >= RATE_MAX)
}

fn check_origin(state: &AppState, uri: &Uri, headers: &HeaderMap) -> Result<(), ApiError> {
    match request_origin(headers) {
        Some(o) if !allowed_origins(state, uri, headers).iter().any(|a| a == o) => {
            Err(ApiError::Forbidden)
        }
        _ => Ok(()),
    }
}

fn opt(v: &Option<String>) -> JsValue {
    v.as_deref().map(JsValue::from).unwrap_or(JsValue::NULL)
}

/* ---------------- handlers ---------------- */

#[worker::send]
pub async fn health(State(state): State<AppState>, uri: Uri, headers: HeaderMap) -> Response {
    let c = cors(&state, &uri, &headers);
    let result = async {
        let db = state.env.d1("DB")?;
        let up = db
            .prepare("SELECT 1 AS up")
            .first::<f64>(Some("up"))
            .await?;
        Ok::<_, ApiError>(reply(
            StatusCode::OK,
            json!({ "ok": true, "db": up == Some(1.0) }),
            c.clone(),
        ))
    }
    .await;
    finish(result, c)
}

pub async fn preflight(State(state): State<AppState>, uri: Uri, headers: HeaderMap) -> Response {
    let mut res = StatusCode::NO_CONTENT.into_response();
    for (k, v) in cors(&state, &uri, &headers) {
        res.headers_mut().insert(k, v);
    }
    res
}

#[worker::send]
pub async fn signups(
    State(state): State<AppState>,
    uri: Uri,
    headers: HeaderMap,
    body: Bytes,
) -> Response {
    let c = cors(&state, &uri, &headers);
    let result = async {
        check_origin(&state, &uri, &headers)?;
        let body = read_json(&headers, &body)?;
        if is_bot(&body) {
            return Ok(reply(StatusCode::CREATED, json!({ "ok": true }), c.clone()));
        }
        let name = text(&body, "name", 80, true)?.unwrap_or_default();
        let contact = text(&body, "contact", 120, true)?.unwrap_or_default();
        if !is_phone(&contact) && !is_email(&contact) {
            return Err(bad("contact must be a phone number or email"));
        }
        let mut interests: Vec<&str> = vec![];
        if let Some(Value::Array(items)) = body.get("interests") {
            for id in items.iter().filter_map(Value::as_str) {
                if let Some(known) = INTEREST_IDS.iter().find(|k| **k == id)
                    && !interests.contains(known)
                {
                    interests.push(known);
                }
            }
        }
        let hash = ip_hash(&state, &headers);
        if too_many_recent(&state, "signups", &hash).await? {
            return Err(ApiError::TooMany);
        }
        let interests_json = serde_json::to_string(&interests).unwrap_or_else(|_| "[]".into());
        state
            .env
            .d1("DB")?
            .prepare("INSERT INTO signups (name, contact, interests, lang, ip_hash) VALUES (?1, ?2, ?3, ?4, ?5)")
            .bind(&[name.as_str().into(), contact.as_str().into(), interests_json.as_str().into(), lang(&body).into(), hash.as_str().into()])?
            .run()
            .await?;
        Ok(reply(StatusCode::CREATED, json!({ "ok": true }), c.clone()))
    }
    .await;
    finish(result, c)
}

#[worker::send]
pub async fn tent_requests(
    State(state): State<AppState>,
    uri: Uri,
    headers: HeaderMap,
    body: Bytes,
) -> Response {
    let c = cors(&state, &uri, &headers);
    let result = async {
        check_origin(&state, &uri, &headers)?;
        let body = read_json(&headers, &body)?;
        if is_bot(&body) {
            return Ok(reply(StatusCode::CREATED, json!({ "ok": true }), c.clone()));
        }
        let name = text(&body, "name", 80, true)?.unwrap_or_default();
        let phone = text(&body, "phone", 40, true)?.unwrap_or_default();
        if !is_phone(&phone) {
            return Err(bad("phone is not valid"));
        }
        let brand = text(&body, "brand", 100, false)?;
        let category = one_of(&body, "category", &CATEGORY_IDS)?;
        let tent_type = one_of(&body, "tentType", &TENT_TYPE_IDS)?;
        let event_slug = text(&body, "eventSlug", 80, true)?.unwrap_or_default();
        if event(&event_slug).is_none() {
            return Err(bad("eventSlug is not valid"));
        }
        let hash = ip_hash(&state, &headers);
        if too_many_recent(&state, "tent_requests", &hash).await? {
            return Err(ApiError::TooMany);
        }
        state
            .env
            .d1("DB")?
            .prepare("INSERT INTO tent_requests (name, phone, brand, category, event_slug, tent_type, lang, ip_hash) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)")
            .bind(&[
                name.as_str().into(),
                phone.as_str().into(),
                opt(&brand),
                category.as_str().into(),
                event_slug.as_str().into(),
                tent_type.as_str().into(),
                lang(&body).into(),
                hash.as_str().into(),
            ])?
            .run()
            .await?;
        Ok(reply(StatusCode::CREATED, json!({ "ok": true }), c.clone()))
    }
    .await;
    finish(result, c)
}

pub async fn not_found(State(state): State<AppState>, uri: Uri, headers: HeaderMap) -> Response {
    reply(
        StatusCode::NOT_FOUND,
        json!({ "ok": false, "error": "Not found" }),
        cors(&state, &uri, &headers),
    )
}
