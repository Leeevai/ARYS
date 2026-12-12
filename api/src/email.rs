//! Optional login-code emails through Resend (free: 3,000/month, 100/day).
//! Switched on by setting the RESEND_API_KEY secret and the EMAIL_FROM var
//! (e.g. "ARYS <hello@your-domain>"), which needs a domain verified in Resend.

use serde_json::json;
use worker::{Fetch, Headers, Method, Request, RequestInit};

pub fn enabled(env: &worker::Env) -> bool {
    env.secret("RESEND_API_KEY").is_ok()
        && env
            .var("EMAIL_FROM")
            .is_ok_and(|v| !v.to_string().is_empty())
}

pub async fn send_login_code(
    env: &worker::Env,
    to: &str,
    code: &str,
    lang: &str,
) -> worker::Result<()> {
    let key = env.secret("RESEND_API_KEY")?.to_string();
    let from = env.var("EMAIL_FROM")?.to_string();
    let (subject, line) = if lang == "ar" {
        (
            format!("رمز الدخول إلى آريس: {code}"),
            "رمز الدخول الخاص بك (صالح لمدة 10 دقائق):",
        )
    } else {
        (
            format!("Your ARYS sign-in code: {code}"),
            "Your sign-in code (valid for 10 minutes):",
        )
    };
    let html = format!(
        r#"<div style="font-family:system-ui,sans-serif;max-width:420px;margin:auto;padding:24px;color:#1e1030"><h2 style="margin:0 0 8px">ARYS</h2><p>{line}</p><p style="font-size:34px;font-weight:800;letter-spacing:8px;margin:16px 0">{code}</p><p style="color:#5b4b6e;font-size:13px">If you didn't ask for this, you can ignore this email.</p></div>"#
    );
    let body = json!({ "from": from, "to": [to], "subject": subject, "html": html, "text": format!("{line} {code}") });

    let headers = Headers::new();
    headers.set("authorization", &format!("Bearer {key}"))?;
    headers.set("content-type", "application/json")?;
    let mut init = RequestInit::new();
    init.with_method(Method::Post)
        .with_headers(headers)
        .with_body(Some(body.to_string().into()));
    let req = Request::new_with_init("https://api.resend.com/emails", &init)?;
    let res = Fetch::Request(req).send().await?;
    if res.status_code() >= 300 {
        return Err(worker::Error::RustError(format!(
            "email provider returned {}",
            res.status_code()
        )));
    }
    Ok(())
}
