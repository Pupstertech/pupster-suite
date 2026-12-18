//! Community and project links (shown in Help ▸, the About dialog, the start screen and the
//! header's Discord button).

pub const APP_NAME: &str = "Pupster Effects";
pub const APP_SLUG: &str = "pupster-effects";
pub const DISCORD: &str = "https://www.pupster.co.nz/contact";
pub const WEBSITE: &str = "https://www.pupster.co.nz/";
pub const APP_PAGE: &str = "https://www.pupster.co.nz/";
pub const GITHUB: &str = "https://pupster.co.nz";
pub const ISSUES: &str = "https://pupster.co.nz";

/// Sibling apps of the Pupster family: (name, what it is, GitHub repo, app page).
pub const SIBLINGS: &[(&str, &str)] = &[
    ("Pupster Photo", "pupster-photo"),
    ("Pupster Vector", "pupster-vector"),
    ("Pupster Film", "pupster-film"),
    ("Pupster Light", "pupster-light"),
    ("Pupster PDF", "pupster-pdf"),
    ("Pupster Design", "pupster-design"),
];

pub fn github_of(slug: &str) -> String {
    format!("https://github.com/pupster-nz/{slug}")
}
pub fn page_of(slug: &str) -> String {
    format!("https://www.pupster.co.nz/contact?app={slug}")
}
