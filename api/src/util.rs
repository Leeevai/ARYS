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

#[derive(serde::Deserialize)]
struct PhoneCountry {
    dial: String,
    rules: Vec<(String, usize, usize)>,
}

/// Shared with the website: src/data/phones.json (Lebanon first).
fn phone_countries() -> &'static [PhoneCountry] {
    static C: std::sync::OnceLock<Vec<PhoneCountry>> = std::sync::OnceLock::new();
    C.get_or_init(|| {
        serde_json::from_str(include_str!("../../src/data/phones.json")).unwrap_or_default()
    })
}

fn fits(c: &PhoneCountry, nsn: &str) -> bool {
    c.rules.iter().any(|(prefix, min, max)| {
        nsn.starts_with(prefix.as_str()) && (*min..=*max).contains(&nsn.len())
    })
}

/// Validate a phone number and return it as E.164 (`+96171123456`).
/// Lebanese numbers may be typed locally (`03 123 456`, `71-123456`, `01 234 567`);
/// other countries need `+` or `00` and their code. Arabic-Indic digits are accepted.
pub fn normalize_phone(input: &str) -> Option<String> {
    let mut raw = String::new();
    let mut plus = false;
    for c in input.trim().chars() {
        match c {
            '0'..='9' => raw.push(c),
            '\u{0660}'..='\u{0669}' => raw.push(char::from(b'0' + (c as u32 - 0x0660) as u8)),
            '\u{06F0}'..='\u{06F9}' => raw.push(char::from(b'0' + (c as u32 - 0x06F0) as u8)),
            '+' if raw.is_empty() && !plus => plus = true,
            ' '
            | '-'
            | '('
            | ')'
            | '.'
            | '/'
            | '\u{200e}'
            | '\u{200f}'
            | '\u{202a}'..='\u{202e}'
            | '\u{2066}'..='\u{2069}' => {}
            _ => return None,
        }
    }
    if raw.is_empty() {
        return None;
    }
    let countries = phone_countries();
    let intl = if plus {
        Some(raw.as_str())
    } else if let Some(rest) = raw.strip_prefix("00") {
        Some(rest)
    } else if raw.starts_with("961") && (10..=11).contains(&raw.len()) {
        Some(raw.as_str())
    } else {
        None
    };
    let Some(intl) = intl else {
        let lb = countries.first()?;
        let nsn = raw.strip_prefix('0').unwrap_or(&raw);
        return fits(lb, nsn).then(|| format!("+{}{nsn}", lb.dial));
    };
    let country = [3, 2, 1]
        .iter()
        .filter(|n| intl.len() > **n)
        .find_map(|n| countries.iter().find(|c| c.dial == intl[..*n]));
    match country {
        Some(c) => {
            let rest = &intl[c.dial.len()..];
            let nsn = rest.strip_prefix('0').unwrap_or(rest);
            fits(c, nsn).then(|| format!("+{}{nsn}", c.dial))
        }
        None => {
            ((8..=15).contains(&intl.len()) && !intl.starts_with('0')).then(|| format!("+{intl}"))
        }
    }
}

pub const PHONE_ERROR: &str =
    "Please enter a valid phone number, e.g. 03 123 456, 71 123 456 or +971 50 123 4567";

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

pub fn ct_eq_bytes(a: &[u8], b: &[u8]) -> bool {
    a.len() == b.len() && a.iter().zip(b).fold(0u8, |acc, (x, y)| acc | (x ^ y)) == 0
}

/// Parse a JSON array of strings stored in a TEXT column.
pub fn json_strings(s: &str) -> Vec<String> {
    serde_json::from_str::<Vec<String>>(s).unwrap_or_default()
}

/// SQLite stores booleans as 0/1 numbers.
pub fn flag(v: f64) -> bool {
    v != 0.0
}

pub fn b(v: bool) -> f64 {
    if v { 1.0 } else { 0.0 }
}

/// URL-friendly slug: "ARYS Christmas Village 2026" -> "arys-christmas-village-2026".
pub fn slugify(s: &str) -> String {
    let mut out = String::new();
    for c in s.to_lowercase().chars() {
        if c.is_ascii_alphanumeric() {
            out.push(c);
        } else if !out.ends_with('-') && !out.is_empty() {
            out.push('-');
        }
    }
    out.trim_end_matches('-').chars().take(60).collect()
}

pub fn is_slug(s: &str) -> bool {
    !s.is_empty()
        && s.len() <= 80
        && s.chars()
            .all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '-')
        && !s.starts_with('-')
}

/// Multi-line text: keeps line breaks (at most one blank line in a row),
/// drops other control characters and trailing spaces.
pub fn clean_block(s: &str) -> String {
    let mut out: Vec<String> = vec![];
    for line in s.replace("\r\n", "\n").replace('\r', "\n").split('\n') {
        let line = clean(line);
        if line.is_empty() && out.last().is_none_or(|l| l.is_empty()) {
            continue;
        }
        out.push(line);
    }
    while out.last().is_some_and(|l| l.is_empty()) {
        out.pop();
    }
    out.join("\n")
}

pub fn is_hex_color(s: &str) -> bool {
    s.len() == 7 && s.starts_with('#') && s[1..].chars().all(|c| c.is_ascii_hexdigit())
}

/// Days since 1970-01-01 for a civil date (proleptic Gregorian).
fn days_from_civil(y: i64, m: i64, d: i64) -> i64 {
    let y = if m <= 2 { y - 1 } else { y };
    let era = if y >= 0 { y } else { y - 399 } / 400;
    let yoe = y - era * 400;
    let doy = (153 * (m + if m > 2 { -3 } else { 9 }) + 2) / 5 + d - 1;
    let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
    era * 146_097 + doe - 719_468
}

fn civil_day(iso: &str) -> Option<i64> {
    let y = iso.get(0..4)?.parse().ok()?;
    let m = iso.get(5..7)?.parse().ok()?;
    let d = iso.get(8..10)?.parse().ok()?;
    Some(days_from_civil(y, m, d))
}

/// Calendar days a festival runs, counting both ends (Beirut dates, taken from
/// the ISO strings, which carry Beirut's offset): 11 → 20 Dec is 10 days.
pub fn festival_days(start_iso: &str, end_iso: &str) -> i64 {
    match (civil_day(start_iso), civil_day(end_iso)) {
        (Some(a), Some(b)) => (b - a + 1).clamp(1, 366),
        _ => 1,
    }
}

#[cfg(test)]
mod tests {
    use super::normalize_phone as n;

    #[test]
    fn lebanese_numbers() {
        assert_eq!(n("03 123 456").as_deref(), Some("+9613123456"));
        assert_eq!(n("71-123456").as_deref(), Some("+96171123456"));
        assert_eq!(n("+961 71 123 456").as_deref(), Some("+96171123456"));
        assert_eq!(n("00961 3 123456").as_deref(), Some("+9613123456"));
        assert_eq!(n("96181123456").as_deref(), Some("+96181123456"));
        assert_eq!(n("01 234 567").as_deref(), Some("+9611234567"));
        assert_eq!(n("٠٣١٢٣٤٥٦").as_deref(), Some("+9613123456"));
        assert_eq!(n("+961 0 3 123 456").as_deref(), Some("+9613123456"));
        assert_eq!(n("72 123 456"), None);
        assert_eq!(n("03 123 45"), None);
        assert_eq!(n("71 123 4567"), None);
        assert_eq!(n("hello"), None);
        assert_eq!(n("3+123456"), None);
    }

    #[test]
    fn days_and_text_blocks() {
        use super::{clean_block, festival_days, is_hex_color};
        assert_eq!(
            festival_days("2026-12-11T16:00:00+02:00", "2026-12-20T23:00:00+02:00"),
            10
        );
        assert_eq!(
            festival_days("2026-12-31T16:00:00+02:00", "2027-01-02T01:00:00+02:00"),
            3
        );
        assert_eq!(
            festival_days("2028-02-28T10:00:00+02:00", "2028-03-01T10:00:00+02:00"),
            3
        );
        assert_eq!(
            festival_days("2026-05-01T10:00:00+03:00", "2026-05-01T22:00:00+03:00"),
            1
        );
        assert_eq!(
            clean_block("  Setup Friday 9am \r\n\n\n\nBring\tyour table \n\n"),
            "Setup Friday 9am\n\nBring your table"
        );
        assert!(is_hex_color("#1e1030") && !is_hex_color("#12345") && !is_hex_color("red"));
    }

    #[test]
    fn international_numbers() {
        assert_eq!(n("+971 50 123 4567").as_deref(), Some("+971501234567"));
        assert_eq!(n("+971 050 123 4567").as_deref(), Some("+971501234567"));
        assert_eq!(n("+33 6 12 34 56 78").as_deref(), Some("+33612345678"));
        assert_eq!(n("+1 (415) 555-0123").as_deref(), Some("+14155550123"));
        assert_eq!(n("+380 50 123 4567").as_deref(), Some("+380501234567"));
        assert_eq!(n("+971 50 123"), None);
        assert_eq!(n("+12"), None);
    }
}
