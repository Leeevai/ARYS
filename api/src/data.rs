//! Festival data shared with the website, plus the fixed option ids.

use serde::Deserialize;
use std::sync::OnceLock;

#[derive(Deserialize)]
pub struct Localized {
    pub en: String,
}

#[derive(Deserialize)]
pub struct Event {
    pub slug: String,
    pub title: Localized,
    pub city: Localized,
    pub start: String,
    pub end: String,
}

/// The same file the website reads (src/data/events.json), compiled in.
const EVENTS_JSON: &str = include_str!("../../src/data/events.json");

pub fn events() -> &'static [Event] {
    static EVENTS: OnceLock<Vec<Event>> = OnceLock::new();
    EVENTS.get_or_init(|| serde_json::from_str(EVENTS_JSON).expect("src/data/events.json is valid"))
}

pub fn event(slug: &str) -> Option<&'static Event> {
    events().iter().find(|e| e.slug == slug)
}

pub fn event_title(slug: &str) -> String {
    event(slug)
        .map(|e| e.title.en.clone())
        .unwrap_or_else(|| slug.to_string())
}

// Keep in sync with src/data/options.ts (the website sends these ids).
pub const INTEREST_IDS: [&str; 6] = ["christmas", "ramadan", "kids", "food", "music", "selling"];
pub const CATEGORY_IDS: [&str; 6] = ["food", "sweets", "crafts", "fashion", "kids", "other"];
pub const TENT_TYPE_IDS: [&str; 4] = ["mini", "classic", "corner", "food"];
pub const TENT_STATUSES: [&str; 4] = ["new", "contacted", "confirmed", "declined"];

/// Human labels for ids in the dashboard and CSV exports.
pub fn label(id: &str) -> &str {
    match id {
        "christmas" => "Christmas",
        "ramadan" => "Ramadan",
        "kids" => "Kids",
        "food" => "Food",
        "music" => "Music",
        "selling" => "Selling",
        "sweets" => "Sweets",
        "crafts" => "Crafts & gifts",
        "fashion" => "Fashion",
        "other" => "Other",
        "mini" => "Mini stall",
        "classic" => "Classic tent",
        "corner" => "Corner tent",
        "new" => "New",
        "contacted" => "Contacted",
        "confirmed" => "Confirmed",
        "declined" => "Declined",
        other => other,
    }
}

pub fn tent_label(id: &str) -> &str {
    if id == "food" { "Food spot" } else { label(id) }
}

pub fn status_color(status: &str) -> &'static str {
    match status {
        "new" => "#ffc83d",
        "contacted" => "#47b8ff",
        "confirmed" => "#1fd1a1",
        _ => "#cfc6d8",
    }
}
