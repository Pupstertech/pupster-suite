//! Help → community and project links (the Pupster Discord, website, this app's page and its
//! GitHub repository). The commands return the URL; the frontend opens it.

use serde_json::{Value, json};

use super::*;

/// The app's id on pupster.co.nz and GitHub.
pub const APP_ID: &str = "pupster-vector";
pub const DISCORD_URL: &str = "https://www.pupster.co.nz/contact";
pub const WEBSITE_URL: &str = "https://www.pupster.co.nz/";

/// This app's page on the website.
pub fn app_page_url() -> String {
    format!("{WEBSITE_URL}/apps/{APP_ID}")
}

/// This app's source repository.
pub fn github_url() -> String {
    format!("https://github.com/pupster-nz/{APP_ID}")
}

pub fn specs() -> Vec<CommandSpec> {
    vec![
        cmd!(query "help.discord", "Join Our Support", ["Help"], None, "{} → {url} the Pupster community Support", always, |_, _| url(DISCORD_URL.into())),
        cmd!(query "help.website", "Pupster Website", ["Help"], None, "{} → {url}", always, |_, _| url(WEBSITE_URL.into())),
        cmd!(query "help.appPage", "Pupster Vector on pupster.co.nz", ["Help"], None, "{} → {url} this app's page", always, |_, _| url(app_page_url())),
        cmd!(query "help.github", "Pupster Vector support", ["Help"], None, "{} → {url} source code, issues and releases", always, |_, _| url(github_url())),
        cmd!(query "help.links", "Links", [], None, "{} → {discord, website, appPage, github}", always, |_, _| {
            Ok(json!({ "discord": DISCORD_URL, "website": WEBSITE_URL, "appPage": app_page_url(), "github": github_url() }))
        }),
    ]
}

fn url(u: String) -> Result<Value> {
    Ok(json!({ "url": u }))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn links() {
        let mut s = Session::new();
        assert_eq!(s.execute("help.discord", &json!({})).unwrap()["url"], "https://www.pupster.co.nz/contact");
        assert_eq!(s.execute("help.appPage", &json!({})).unwrap()["url"], "https://www.pupster.co.nz/");
        assert_eq!(s.execute("help.github", &json!({})).unwrap()["url"], "https://pupster.co.nz");
        assert_eq!(s.execute("help.links", &json!({})).unwrap()["website"], "https://www.pupster.co.nz/");
    }
}
