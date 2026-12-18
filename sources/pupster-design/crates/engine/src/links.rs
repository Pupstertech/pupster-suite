//! Pupster community and project links (Help menu, About, start screen, CLI, MCP).

use serde_json::{Value, json};

/// The app's slug on pupster.co.nz and GitHub.
pub const APP: &str = "pupster-design";
/// The Pupster community Discord.
pub const DISCORD: &str = "https://www.pupster.co.nz/contact";
/// The Pupster website.
pub const WEBSITE: &str = "https://www.pupster.co.nz/";
/// Pupster Design's page on the Pupster website.
pub const APP_PAGE: &str = "https://www.pupster.co.nz/";
/// Pupster Design's source repository.
pub const GITHUB: &str = "https://pupster.co.nz";
/// Where to report bugs and request features.
pub const ISSUES: &str = "https://pupster.co.nz";

/// All links as JSON (the `app.links` command).
pub fn all() -> Value {
    json!({
        "discord": DISCORD,
        "website": WEBSITE,
        "appPage": APP_PAGE,
        "github": GITHUB,
        "issues": ISSUES,
    })
}

/// A link by key (`discord`, `website`, `appPage`, `github`, `issues`).
pub fn get(key: &str) -> Option<&'static str> {
    Some(match key {
        "discord" => DISCORD,
        "website" => WEBSITE,
        "appPage" => APP_PAGE,
        "github" => GITHUB,
        "issues" => ISSUES,
        _ => return None,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn links_follow_the_app_slug() {
        assert!(APP_PAGE.ends_with(&format!("/apps/{APP}")));
        assert!(GITHUB.ends_with(&format!("/pupster-nz/{APP}")));
        assert!(ISSUES.starts_with(GITHUB));
        for k in ["discord", "website", "appPage", "github", "issues"] {
            assert!(get(k).is_some_and(|u| u.starts_with("https://")), "{k}");
            assert_eq!(all()[k], get(k).unwrap());
        }
    }
}
