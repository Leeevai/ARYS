//! Embeds the newest migration's file name, so /api/health can tell when the
//! code is newer than the database (a migration that didn't run).
use std::fs;

fn main() {
    println!("cargo:rerun-if-changed=migrations");
    let latest = fs::read_dir("migrations")
        .map(|dir| {
            dir.filter_map(|e| e.ok()?.file_name().into_string().ok())
                .filter(|n| n.ends_with(".sql"))
                .max()
                .unwrap_or_default()
        })
        .unwrap_or_default();
    println!("cargo:rustc-env=LATEST_MIGRATION={latest}");
}
