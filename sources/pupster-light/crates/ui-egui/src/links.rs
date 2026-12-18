//! Community and project links (Help menu, About dialog, top-bar Discord button).

/// The app's id in Pupster URLs.
pub const APP: &str = "pupster-light";
/// The Pupster community Discord.
pub const DISCORD: &str = "https://www.pupster.co.nz/contact";
/// The Pupster website.
pub const WEBSITE: &str = "https://www.pupster.co.nz/";
/// This app's page on the Pupster website.
pub const APP_PAGE: &str = "https://www.pupster.co.nz/";
/// This app's source repository.
pub const GITHUB: &str = "https://pupster.co.nz";

/// (UI command id, menu label, URL) for each link, in Help-menu order.
/// The user documentation (docs/ in the repository).
pub const HELP: &str = "https://pupster.co.nz";

pub const LINKS: &[(&str, &str, &str)] = &[
    ("app.help", "Pupster Light Help", HELP),
    ("app.discord", "Contact Pupster", DISCORD),
    ("app.website", "Pupster Light Website", APP_PAGE),
    ("app.github", "Pupster Light support", GITHUB),
    ("app.pupster", "Pupster Website", WEBSITE),
    ("app.feedback", "Send Feedback…", FEEDBACK),
];

/// Where feedback and bug reports go.
pub const FEEDBACK: &str = "https://pupster.co.nz";

/// The URL behind a link command id.
pub fn url_of(cmd: &str) -> Option<&'static str> {
    LINKS.iter().find(|(id, _, _)| *id == cmd).map(|(_, _, u)| *u)
}

/// Open `url` in the user's browser (through the host's `open_url` service).
pub fn open(app: &mut crate::PupsterLightApp, url: &str) -> Result<serde_json::Value, String> {
    let open = app.services.open_url.as_mut().ok_or("can't open links here")?;
    open(url)?;
    Ok(serde_json::json!({ "url": url }))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn links_are_https_and_name_this_app() {
        for (id, label, url) in LINKS {
            assert!(url.starts_with("https://"), "{id}");
            assert!(!label.is_empty());
            assert_eq!(url_of(id), Some(*url));
        }
        assert!(APP_PAGE.ends_with(&format!("/apps/{APP}")));
        assert!(GITHUB.ends_with(&format!("/pupster-nz/{APP}")));
    }
}
