//! Small helpers: input cleaning, validation, escaping, hashing and dates.

use sha2::{Digest, Sha256};
use worker::js_sys;
use worker::wasm_bindgen::JsValue;

/// Collapse whitespace, strip control characters and trim.
pub fn clean(s: &str) -> String {
    s.chars()
        .map(|c| if c.is_control() { ' ' } else { c })
        .collect::<String>()
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
}

/// `+961 3 555 666`, `03-555666`, `(01) 234 567`, ...
pub fn is_phone(s: &str) -> bool {
    let body = s.strip_prefix('+').unwrap_or(s);
    let len = s.chars().count();
    (6..=24).contains(&len)
        && body
            .chars()
            .all(|c| c.is_ascii_digit() || matches!(c, ' ' | '-' | '(' | ')' | '.'))
        && body.chars().filter(|c| c.is_ascii_digit()).count() >= 6
}

pub fn is_email(s: &str) -> bool {
    if s.chars().any(char::is_whitespace) {
        return false;
    }
    let mut parts = s.split('@');
    let (Some(local), Some(domain), None) = (parts.next(), parts.next(), parts.next()) else {
        return false;
    };
    let Some((host, tld)) = domain.rsplit_once('.') else {
        return false;
    };
    !local.is_empty() && !host.is_empty() && tld.chars().count() >= 2
}

pub fn esc(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    for c in s.chars() {
        match c {
            '&' => out.push_str("&amp;"),
            '<' => out.push_str("&lt;"),
            '>' => out.push_str("&gt;"),
            '"' => out.push_str("&quot;"),
            '\'' => out.push_str("&#39;"),
            _ => out.push(c),
        }
    }
    out
}

/// CSV cell, guarding against spreadsheet formula injection
/// (plain phone numbers such as +961 3 555 666 are left as they are).
pub fn csv_cell(s: &str) -> String {
    let phone_like = s
        .strip_prefix('+')
        .unwrap_or(s)
        .chars()
        .all(|c| c.is_ascii_digit() || matches!(c, ' ' | '(' | ')' | '.'));
    let mut v = s.to_string();
    if s.starts_with(['=', '+', '-', '@', '\t', '\r']) && !phone_like {
        v = format!("'{v}");
    }
    if v.contains([',', '"', '\n']) {
        format!("\"{}\"", v.replace('"', "\"\""))
    } else {
        v
    }
}

pub fn sha256_hex(s: &str) -> String {
    Sha256::digest(s.as_bytes())
        .iter()
        .map(|b| format!("{b:02x}"))
        .collect()
}

/// Constant-time comparison (both sides hashed first so lengths match).
pub fn ct_eq(a: &str, b: &str) -> bool {
    let (ha, hb) = (Sha256::digest(a.as_bytes()), Sha256::digest(b.as_bytes()));
    ha.iter()
        .zip(hb.iter())
        .fold(0u8, |acc, (x, y)| acc | (x ^ y))
        == 0
}

pub fn wa_link(phone: &str) -> String {
    format!(
        "https://wa.me/{}",
        phone
            .chars()
            .filter(char::is_ascii_digit)
            .collect::<String>()
    )
}

/* ---------- dates (via the JavaScript Intl API, which knows Beirut's DST rules) ---------- */

pub fn now_ms() -> f64 {
    js_sys::Date::now()
}

/// Milliseconds since epoch for an ISO string, or D1's UTC "YYYY-MM-DD HH:MM:SS".
pub fn parse_ms(s: &str) -> f64 {
    let iso = if s.len() == 19 && s.as_bytes().get(10) == Some(&b' ') {
        format!("{}Z", s.replacen(' ', "T", 1))
    } else {
        s.to_string()
    };
    js_sys::Date::parse(&iso)
}

pub fn fmt_date(ms: f64, time_zone: &str, opts: &[(&str, &str)]) -> String {
    let o = js_sys::Object::new();
    let _ = js_sys::Reflect::set(&o, &"timeZone".into(), &time_zone.into());
    for (k, v) in opts {
        let _ = js_sys::Reflect::set(&o, &(*k).into(), &(*v).into());
    }
    let dtf = js_sys::Intl::DateTimeFormat::new(&js_sys::Array::of1(&"en-GB".into()), &o);
    let date = js_sys::Date::new(&JsValue::from_f64(ms));
    dtf.format()
        .call1(&JsValue::NULL, &date)
        .ok()
        .and_then(|v| v.as_string())
        .unwrap_or_default()
}

/// "12 Dec, 14:05" in Beirut time.
pub fn beirut(utc: &str) -> String {
    fmt_date(
        parse_ms(utc),
        "Asia/Beirut",
        &[
            ("day", "numeric"),
            ("month", "short"),
            ("hour", "2-digit"),
            ("minute", "2-digit"),
        ],
    )
}

/// "12/12/2026, 14:05" in Beirut time, for CSV files.
pub fn beirut_short(utc: &str) -> String {
    fmt_date(
        parse_ms(utc),
        "Asia/Beirut",
        &[("dateStyle", "short"), ("timeStyle", "short")],
    )
}

/// "2026-12-12" (UTC) for a timestamp.
pub fn iso_day(ms: f64) -> String {
    let iso: String = js_sys::Date::new(&JsValue::from_f64(ms))
        .to_iso_string()
        .into();
    iso.get(..10).unwrap_or_default().to_string()
}
