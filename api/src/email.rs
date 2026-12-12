//! Sign-in code emails. Free, no domain needed: Brevo's free plan (300 emails/day)
//! with one verified sender address (e.g. a Gmail address).
//!
//! Switched on by the `BREVO_API_KEY` secret plus the `EMAIL_FROM` var
//! (`ARYS <arys.lb@gmail.com>`). `RESEND_API_KEY` works too, once you own a domain.
//! `EMAIL_DAILY_CAP` (default 250) keeps us under the free daily quota.

use serde_json::json;
use worker::{Fetch, Headers, Method, Request, RequestInit};

enum Provider {
    Brevo(String),
    Resend(String),
}

fn provider(env: &worker::Env) -> Option<Provider> {
    let secret = |name: &str| {
        env.secret(name)
            .ok()
            .map(|s| s.to_string())
            .filter(|s| !s.trim().is_empty())
    };
    secret("BREVO_API_KEY")
        .map(Provider::Brevo)
        .or_else(|| secret("RESEND_API_KEY").map(Provider::Resend))
}

fn var(env: &worker::Env, name: &str) -> Option<String> {
    env.var(name)
        .ok()
        .map(|v| v.to_string())
        .filter(|v| !v.trim().is_empty())
}

pub fn enabled(env: &worker::Env) -> bool {
    provider(env).is_some() && var(env, "EMAIL_FROM").is_some()
}

pub fn daily_cap(env: &worker::Env) -> f64 {
    var(env, "EMAIL_DAILY_CAP")
        .and_then(|v| v.parse().ok())
        .unwrap_or(250.0)
}

/// `ARYS <hello@x.com>` → ("ARYS", "hello@x.com"); a bare address gets the name "ARYS".
fn split_from(from: &str) -> (String, String) {
    match (from.find('<'), from.rfind('>')) {
        (Some(a), Some(b)) if a < b => {
            let name = from[..a].trim().trim_matches('"').trim();
            let name = if name.is_empty() { "ARYS" } else { name };
            (name.to_string(), from[a + 1..b].trim().to_string())
        }
        _ => ("ARYS".to_string(), from.trim().to_string()),
    }
}

pub async fn send_login_code(
    env: &worker::Env,
    to: &str,
    code: &str,
    lang: &str,
) -> worker::Result<()> {
    let provider =
        provider(env).ok_or_else(|| worker::Error::RustError("no email provider".into()))?;
    let from =
        var(env, "EMAIL_FROM").ok_or_else(|| worker::Error::RustError("EMAIL_FROM".into()))?;
    let (from_name, from_email) = split_from(&from);
    let ar = lang == "ar";
    let subject = if ar {
        format!("رمز الدخول إلى آريس: {code}")
    } else {
        format!("Your ARYS code: {code}")
    };
    let line = if ar {
        "رمزك لتأكيد الإيميل والدخول (صالح لمدة 10 دقائق):"
    } else {
        "Your code to confirm your email and sign in (valid for 10 minutes):"
    };
    let ignore = if ar {
        "إذا ما طلبت هالرمز، فيك تتجاهل هالإيميل."
    } else {
        "If you didn't ask for this, you can ignore this email."
    };
    let dir = if ar { "rtl" } else { "ltr" };
    let html = format!(
        r#"<div dir="{dir}" style="font-family:system-ui,-apple-system,Segoe UI,sans-serif;max-width:440px;margin:auto;padding:28px 24px;color:#1e1030;background:#fff8ec;border-radius:20px"><div style="font-size:28px;font-weight:900;letter-spacing:1px;color:#ff3d8b">ARYS</div><p style="font-size:16px;line-height:1.5">{line}</p><p dir="ltr" style="font-size:38px;font-weight:800;letter-spacing:10px;margin:18px 0;color:#1e1030;text-align:center;background:#ffe14d;border:3px solid #1e1030;border-radius:16px;padding:10px 0">{code}</p><p style="color:#5b4b6e;font-size:13px">{ignore}</p></div>"#
    );
    let text = format!("{line} {code}\n\n{ignore}");

    let headers = Headers::new();
    headers.set("content-type", "application/json")?;
    headers.set("accept", "application/json")?;
    let (url, body) = match provider {
        Provider::Brevo(key) => {
            headers.set("api-key", &key)?;
            let url = var(env, "BREVO_API_URL")
                .unwrap_or_else(|| "https://api.brevo.com/v3/smtp/email".into());
            let body = json!({
                "sender": { "name": from_name, "email": from_email },
                "to": [{ "email": to }],
                "subject": subject,
                "htmlContent": html,
                "textContent": text,
                "tags": ["login-code"],
            });
            (url, body)
        }
        Provider::Resend(key) => {
            headers.set("authorization", &format!("Bearer {key}"))?;
            let body =
                json!({ "from": from, "to": [to], "subject": subject, "html": html, "text": text });
            ("https://api.resend.com/emails".to_string(), body)
        }
    };
    let mut init = RequestInit::new();
    init.with_method(Method::Post)
        .with_headers(headers)
        .with_body(Some(body.to_string().into()));
    let mut res = Fetch::Request(Request::new_with_init(&url, &init)?)
        .send()
        .await?;
    if res.status_code() >= 300 {
        let detail = res.text().await.unwrap_or_default();
        return Err(worker::Error::RustError(format!(
            "email provider returned {}: {}",
            res.status_code(),
            detail.chars().take(300).collect::<String>()
        )));
    }
    Ok(())
}
