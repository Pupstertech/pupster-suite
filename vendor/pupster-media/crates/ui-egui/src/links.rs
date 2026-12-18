//! Community and project links (Help menu, About dialog, header Discord button, Home screen).
//!
//! Pupster Film is part of the Pupster family: the community lives on the Pupster Discord, every
//! app has a page on the Pupster website and a public GitHub repository.

/// The app's short name, used in the website and repository URLs.
pub const APP: &str = "pupster-film";

/// The Pupster community Discord.
pub const DISCORD: &str = "https://discord.gg/pupster";
/// The Pupster website.
pub const WEBSITE: &str = "https://pupster.co.nz";
/// Pupster Film's page on the Pupster website.
pub const APP_PAGE: &str = "https://pupster.co.nz/apps/pupster-film";
/// Pupster Film's source repository.
pub const GITHUB: &str = "https://pupster.co.nz";
/// New issue on Pupster Film's repository.
pub const ISSUES: &str = "https://pupster.co.nz";

/// (command id, label, url) for every link, in menu order.
pub const ALL: [(&str, &str, &str); 5] = [
    ("help.discord", "Join the Pupster Discord…", DISCORD),
    ("help.website", "Pupster Website", WEBSITE),
    ("help.appPage", "Pupster Film on pupster.co.nz", APP_PAGE),
    ("help.github", "Pupster Film support", GITHUB),
    ("help.reportIssue", "Report an Issue…", ISSUES),
];

/// The URL a `help.*` link command opens.
pub fn url_for(command: &str) -> Option<&'static str> {
    ALL.iter().find(|(id, _, _)| *id == command).map(|(_, _, u)| *u)
}

/// Open `url` in the system browser (a new tab on the web).
pub fn open(ctx: &egui::Context, url: &str) {
    ctx.open_url(egui::OpenUrl::new_tab(url));
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn urls_follow_the_pupster_scheme() {
        assert_eq!(APP_PAGE, format!("{WEBSITE}/apps/{APP}"));
        assert_eq!(GITHUB, format!("https://github.com/pupster-nz/{APP}"));
        assert!(ALL.iter().all(|(id, _, u)| id.starts_with("help.") && u.starts_with("https://")));
        assert_eq!(url_for("help.discord"), Some(DISCORD));
        assert_eq!(url_for("help.nope"), None);
    }
}
