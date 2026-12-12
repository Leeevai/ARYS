//! Request helpers shared by all endpoints: origins/CSRF, JSON parsing, field validation.

use axum::{
    body::Bytes,
    http::{HeaderMap, HeaderValue, Uri, header},
};
use serde_json::Value;

use crate::AppState;
use crate::error::{ApiError, ApiResult, bad};
use crate::util::{clean, sha256_hex};

pub const MAX_JSON: usize = 16 * 1024;

/// The origin this request was made to, e.g. https://arys-lb.pages.dev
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

pub fn request_origin(headers: &HeaderMap) -> Option<&str> {
    headers.get(header::ORIGIN).and_then(|v| v.to_str().ok())
}

/// Sites allowed to post the public forms (the site itself, local dev, extra ones from ALLOWED_ORIGINS).
pub fn allowed_origins(state: &AppState, uri: &Uri, headers: &HeaderMap) -> Vec<String> {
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

/// Public form posts: only from the ARYS site(s).
pub fn check_form_origin(state: &AppState, uri: &Uri, headers: &HeaderMap) -> ApiResult<()> {
    match request_origin(headers) {
        Some(o) if !allowed_origins(state, uri, headers).iter().any(|a| a == o) => {
            Err(ApiError::Forbidden("Origin not allowed"))
        }
        _ => Ok(()),
    }
}

/// Anything that uses the login cookie must come from this very site (CSRF guard,
/// on top of SameSite=Lax cookies and JSON-only bodies).
pub fn require_same_origin(uri: &Uri, headers: &HeaderMap) -> ApiResult<()> {
    let me = self_origin(uri, headers);
    let origin_ok = match request_origin(headers) {
        Some(o) => o == me || o == "http://localhost:5173" || o == "http://localhost:4173",
        None => true,
    };
    let site_ok = headers
        .get("sec-fetch-site")
        .and_then(|v| v.to_str().ok())
        .is_none_or(|s| s == "same-origin" || s == "none");
    if origin_ok && site_ok {
        Ok(())
    } else {
        Err(ApiError::Forbidden("Cross-site request blocked"))
    }
}

pub fn cors_headers(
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

pub fn read_json(headers: &HeaderMap, body: &Bytes) -> ApiResult<Value> {
    let ctype = headers
        .get(header::CONTENT_TYPE)
        .and_then(|v| v.to_str().ok())
        .unwrap_or("");
    if !ctype.contains("application/json") {
        return Err(bad("Send JSON"));
    }
    if body.len() > MAX_JSON {
        return Err(bad("Request is too large"));
    }
    match serde_json::from_slice::<Value>(body) {
        Ok(v @ Value::Object(_)) => Ok(v),
        _ => Err(bad("Invalid JSON")),
    }
}

/// Text field: whitespace collapsed, control characters removed, length checked.
pub fn text(body: &Value, field: &str, max: usize, required: bool) -> ApiResult<Option<String>> {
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

/// Multi-line text (line breaks kept), length checked.
pub fn text_block(
    body: &Value,
    field: &str,
    max: usize,
    required: bool,
) -> ApiResult<Option<String>> {
    match body.get(field) {
        None | Some(Value::Null) if !required => Ok(None),
        Some(Value::String(s)) => {
            let s = crate::util::clean_block(s);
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
        None | Some(Value::Null) => Err(bad(format!("{field} is required"))),
        _ => Err(bad(format!("{field} must be text"))),
    }
}

/// Optional whole number in a range (`null` or missing = None).
pub fn int_opt(body: &Value, field: &str, min: i64, max: i64) -> ApiResult<Option<i64>> {
    match body.get(field) {
        None | Some(Value::Null) => Ok(None),
        Some(v) => match v.as_f64() {
            Some(n) if n.fract() == 0.0 && n >= min as f64 && n <= max as f64 => Ok(Some(n as i64)),
            _ => Err(bad(format!(
                "{field} must be a whole number from {min} to {max}"
            ))),
        },
    }
}

pub fn required(body: &Value, field: &str, max: usize) -> ApiResult<String> {
    Ok(text(body, field, max, true)?.unwrap_or_default())
}

pub fn one_of(body: &Value, field: &str, allowed: &[&str]) -> ApiResult<String> {
    match body.get(field).and_then(Value::as_str) {
        Some(v) if allowed.contains(&v) => Ok(v.to_string()),
        _ => Err(bad(format!("{field} is not valid"))),
    }
}

pub fn boolean(body: &Value, field: &str) -> Option<bool> {
    body.get(field).and_then(Value::as_bool)
}

/// Array of known ids, de-duplicated, unknown ones dropped.
pub fn id_list(body: &Value, field: &str, allowed: &[&str]) -> Vec<String> {
    let mut out: Vec<String> = vec![];
    if let Some(Value::Array(items)) = body.get(field) {
        for id in items.iter().filter_map(Value::as_str) {
            if allowed.contains(&id) && !out.iter().any(|x| x == id) {
                out.push(id.to_string());
            }
        }
    }
    out
}

/// Array of free-text lines (e.g. event highlights).
pub fn text_list(
    body: &Value,
    field: &str,
    max_items: usize,
    max_len: usize,
) -> ApiResult<Vec<String>> {
    let Some(v) = body.get(field) else {
        return Ok(vec![]);
    };
    let Value::Array(items) = v else {
        return Err(bad(format!("{field} must be a list")));
    };
    let mut out = vec![];
    for item in items {
        let Some(s) = item.as_str() else {
            return Err(bad(format!("{field} must be a list of text")));
        };
        let s = clean(s);
        if s.is_empty() {
            continue;
        }
        if s.chars().count() > max_len {
            return Err(bad(format!("{field}: a line is too long")));
        }
        out.push(s);
    }
    if out.len() > max_items {
        return Err(bad(format!("{field}: too many lines")));
    }
    Ok(out)
}

pub fn lang(body: &Value) -> &'static str {
    if body.get("lang").and_then(Value::as_str) == Some("ar") {
        "ar"
    } else {
        "en"
    }
}

/// Bots fill hidden fields; people don't see this one.
pub fn is_bot(body: &Value) -> bool {
    body.get("website")
        .and_then(Value::as_str)
        .is_some_and(|s| !s.is_empty())
}

pub fn ip_hash(state: &AppState, headers: &HeaderMap) -> String {
    let raw = headers
        .get("cf-connecting-ip")
        .and_then(|v| v.to_str().ok())
        .unwrap_or("unknown");
    let ip = match raw.parse::<std::net::IpAddr>() {
        Ok(std::net::IpAddr::V6(v6)) => {
            let s = v6.segments();
            format!("{:x}:{:x}:{:x}:{:x}::/64", s[0], s[1], s[2], s[3])
        }
        _ => raw.to_string(),
    };
    let salt = state
        .env
        .secret("IP_SALT")
        .map(|s| s.to_string())
        .unwrap_or_else(|_| "arys".into());
    sha256_hex(&format!("{salt}:{ip}"))[..32].to_string()
}

pub fn user_agent(headers: &HeaderMap) -> String {
    headers
        .get(header::USER_AGENT)
        .and_then(|v| v.to_str().ok())
        .unwrap_or("")
        .chars()
        .take(200)
        .collect()
}
