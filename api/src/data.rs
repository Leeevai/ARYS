//! Fixed option ids shared with the website (keep in sync with src/data/options.ts)
//! and their human labels for CSV exports.

pub const INTEREST_IDS: [&str; 6] = ["christmas", "ramadan", "kids", "food", "music", "selling"];
pub const CATEGORY_IDS: [&str; 6] = ["food", "sweets", "crafts", "fashion", "kids", "other"];
pub const TENT_TYPE_IDS: [&str; 4] = ["mini", "classic", "corner", "food"];
pub const TENT_STATUSES: [&str; 4] = ["new", "contacted", "confirmed", "declined"];
pub const SEASONS: [&str; 4] = ["christmas", "ramadan", "spring", "summer"];
pub const TAG_IDS: [&str; 6] = ["free", "kids", "food", "music", "night", "family"];
pub const VENDOR_STATES: [&str; 3] = ["open", "soon", "closed"];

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
