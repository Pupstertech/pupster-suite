//! Local Pupster distribution with verified Pupster Launcher self-updates.
//!
//! The suite builder supplies suite.json beside the launcher. All local app
//! paths are relative to that folder and must resolve inside it. Launcher
//! self-updates can be published later at Pupster's update manifest URL
//! (`https://www.pupster.co.nz/updates/launcher.json`, or overridden via
//! `suite.json` `"update_feed_url"` / `PUPSTER_UPDATE_FEED_URL`) so future
//! Pupster IT Services and launcher releases roll out cleanly.

use pupster_launcher_core::catalog::LAUNCHER_ID;
use pupster_launcher_core::protocol::{Backend, Capabilities, Command, Event, JobPhase, LatestRelease, Origin, Source};
use pupster_launcher_core::release::Asset;
use pupster_launcher_core::{InstallSource, Installed, Platform, PupsterApp, Release, SUITE, version};
use serde::Deserialize;
use std::collections::BTreeMap;
use std::path::{Component, Path, PathBuf};
use std::sync::{Arc, mpsc};

const DEFAULT_UPDATE_FEED_URL: &str = "https://www.pupster.co.nz/updates/launcher.json";

#[derive(Clone, Debug, Deserialize)]
struct LocalApp {
    path: String,
    version: String,
}

#[derive(Default, Deserialize)]
struct Suite {
    #[serde(default)]
    apps: BTreeMap<String, LocalApp>,
    #[serde(default)]
    update_feed_url: Option<String>,
}

#[derive(Deserialize)]
struct UpdateManifestAsset {
    name: String,
    #[serde(default)]
    size: u64,
    url: String,
    sha256: String,
}

#[derive(Deserialize)]
struct UpdateManifest {
    tag: String,
    #[serde(default)]
    name: String,
    #[serde(default)]
    notes: String,
    #[serde(default)]
    html_url: String,
    #[serde(default)]
    published_at: Option<i64>,
    #[serde(default)]
    assets: Vec<UpdateManifestAsset>,
}

type PendingInstall = (String, mpsc::Receiver<Result<(), String>>);

pub struct PupsterBackend {
    root: Option<PathBuf>,
    events: Vec<Event>,
    wake: Arc<dyn Fn() + Send + Sync>,
    pending: Option<PendingInstall>,
    self_install: Option<crate::self_update::Install>,
    http: Option<crate::http::Http>,
    paths: Option<crate::paths::Paths>,
    launcher_release: Option<Release>,
    update_check_rx: Option<mpsc::Receiver<Option<Release>>>,
    self_update_rx: Option<mpsc::Receiver<Event>>,
    enable_remote_check: bool,
}

impl PupsterBackend {
    pub fn new(wake: impl Fn() + Send + Sync + 'static) -> Self {
        let root = std::env::current_exe().ok().and_then(|exe| exe.ancestors().find(|p| p.join("suite.json").is_file()).map(Path::to_path_buf));
        let root = root.or_else(|| dirs::data_dir().map(|p| p.join("Pupster Launcher/Distribution")).filter(|p| p.join("suite.json").is_file()));
        Self {
            root,
            events: Vec::new(),
            wake: Arc::new(wake),
            pending: None,
            self_install: crate::self_update::current(),
            http: crate::http::Http::new().ok(),
            paths: crate::paths::Paths::new().ok(),
            launcher_release: None,
            update_check_rx: None,
            self_update_rx: None,
            enable_remote_check: true,
        }
    }

    fn suite(&self) -> Suite {
        let Some(root) = &self.root else { return Suite::default() };
        let path = root.join("suite.json");
        // Bounds protect the UI from an accidentally enormous manifest.
        if std::fs::metadata(&path).map_or(true, |m| m.len() > 1024 * 1024) {
            return Suite::default();
        }
        std::fs::read(path).ok().and_then(|b| serde_json::from_slice(&b).ok()).unwrap_or_default()
    }

    fn update_feed_url(&self, suite: &Suite) -> String {
        if let Ok(url) = std::env::var("PUPSTER_UPDATE_FEED_URL")
            && !url.trim().is_empty()
        {
            return url.trim().to_string();
        }
        if let Some(url) = &suite.update_feed_url
            && !url.trim().is_empty()
        {
            return url.trim().to_string();
        }
        DEFAULT_UPDATE_FEED_URL.to_string()
    }

    fn installed(&self, _app: &PupsterApp, entry: &LocalApp) -> Option<Installed> {
        let path = contained_path(self.root.as_deref()?, &entry.path)?;
        if !path.exists() {
            return None;
        }
        let source = if cfg!(target_os = "macos") { InstallSource::MacApp } else { InstallSource::Binary };
        Some(Installed { version: version::parse(&entry.version), source, location: path.display().to_string(), package: None })
    }

    fn spawn_launcher_update_check(&mut self, suite: &Suite) {
        if !self.enable_remote_check || self.update_check_rx.is_some() {
            return;
        }
        let (Some(http), Some(paths)) = (self.http.clone(), self.paths.clone()) else { return };
        let url = self.update_feed_url(suite);
        if !allowed_pupster_url(&url) {
            return;
        }
        let (tx, rx) = mpsc::channel();
        let wake = self.wake.clone();
        if std::thread::Builder::new()
            .name("pupster-update-check".into())
            .spawn(move || {
                let found = http
                    .get_feed(&url)
                    .ok()
                    .and_then(|body| parse_launcher_update(&body))
                    .filter(|release| {
                        let Some(newest) = release.version.as_ref() else { return false };
                        let Some(current) = crate::self_update::current_version() else { return false };
                        newest > &current && !crate::self_update::just_updated_to(&paths, release)
                    });
                let _ = tx.send(found);
                wake();
            })
            .is_ok()
        {
            self.update_check_rx = Some(rx);
        }
    }

    fn scan(&mut self) {
        self.events.push(Event::CheckStarted);
        if self.pending.is_none()
            && let Some(root) = &self.root
            && let Err(error) = crate::local_packages::recover(root)
        {
            self.error(LAUNCHER_ID.into(), error);
            self.events.push(Event::CheckFinished { at: crate::now(), source: Source::Cache, rate_limited_until: None });
            return;
        }
        let suite = self.suite();
        let packages = self.root.as_deref().map(crate::local_packages::packages).transpose();
        let packages = match packages {
            Ok(value) => value.unwrap_or_default(),
            Err(error) => {
                self.error(LAUNCHER_ID.into(), error);
                BTreeMap::new()
            }
        };
        for app in &SUITE {
            let local = self.local_app(&suite, app);
            let installed = local.as_ref().and_then(|entry| self.installed(app, entry));
            self.events.push(Event::Detected { app: app.id.to_string(), installed });
            let available = packages.get(app.id).map(|p| LocalApp { path: p.path.clone(), version: p.version.clone() }).or(local);
            let latest = match available {
                Some(entry) => LatestRelease::Found(Release {
                    tag: entry.version.clone(),
                    version: version::parse(&entry.version),
                    name: app.name.into(),
                    html_url: "https://www.pupster.co.nz/".into(),
                    notes: "This app is supplied in the local Pupster package collection.".into(),
                    ..Release::default()
                }),
                None => LatestRelease::None,
            };
            self.events.push(Event::Latest { app: app.id.to_string(), latest, from: Origin::PupsterApi });
        }
        self.spawn_launcher_update_check(&suite);
        self.events.push(Event::CheckFinished { at: crate::now(), source: Source::Cache, rate_limited_until: None });
        (self.wake)();
    }

    fn selected(&self, id: &str) -> Result<(&'static PupsterApp, Installed), String> {
        let app = PupsterApp::by_id(id).ok_or("Unknown Pupster app")?;
        let suite = self.suite();
        let local =
            self.local_app(&suite, app).ok_or_else(|| format!("{} is missing. Install the Pupster Suite package containing this app.", app.name))?;
        let installed = self.installed(app, &local).ok_or_else(|| format!("{} could not be found inside this Pupster Suite folder.", app.name))?;
        Ok((app, installed))
    }

    /// Recover real apps in their standard homes when a manifest entry is stale.
    /// This never marks a missing app installed, and never scans another suite.
    fn local_app(&self, suite: &Suite, app: &PupsterApp) -> Option<LocalApp> {
        if let Some(local) = suite.apps.get(app.id).filter(|e| self.installed(app, e).is_some()) {
            return Some(local.clone());
        }
        let root = self.root.as_deref()?;
        if cfg!(target_os = "macos") {
            let relative = format!("Apps/{}.app", app.name);
            let path = contained_path(root, &relative)?;
            return path.join("Contents/Info.plist").is_file().then_some(LocalApp { path: relative, version: String::new() });
        }
        let candidates = if cfg!(windows) {
            [
                format!("Apps/{}/{}.exe", app.name, app.id),
                format!("Apps/{}/{}.exe", app.name, app.name),
            ]
        } else {
            [
                format!("Apps/{}/{}", app.name, app.id),
                format!("Apps/{}/{}", app.name, app.name),
            ]
        };
        for relative in candidates {
            if let Some(path) = contained_path(root, &relative)
                && path.is_file()
            {
                return Some(LocalApp { path: relative, version: String::new() });
            }
        }
        None
    }

    fn start_install(&mut self, app: String) {
        if self.pending.is_some() {
            self.error(app, "Wait for the current app installation to finish.".into());
            return;
        }
        let Some(root) = self.root.clone() else {
            self.error(app, "Install Pupster Launcher together with its suite.json file.".into());
            return;
        };
        let (sender, receiver) = mpsc::channel();
        let wake = self.wake.clone();
        let worker_app = app.clone();
        match std::thread::Builder::new().name("pupster-install".into()).spawn(move || {
            let result = crate::local_packages::install(&root, &worker_app);
            let _ = sender.send(result);
            wake();
        }) {
            Ok(_) => {
                self.pending = Some((app.clone(), receiver));
                self.events.push(Event::Progress { app, phase: JobPhase::Installing });
                (self.wake)();
            }
            Err(error) => self.error(app, format!("Could not start installation: {error}")),
        }
    }

    fn start_self_update(&mut self) {
        if self.self_update_rx.is_some() {
            return;
        }
        let Some(install) = self.self_install.clone() else {
            self.error(LAUNCHER_ID.into(), "This copy of Pupster Launcher cannot self-update. Download the latest Pupster Suite package.".into());
            return;
        };
        let Some(release) = self.launcher_release.clone() else {
            self.error(LAUNCHER_ID.into(), "No newer Pupster Launcher release is currently available.".into());
            return;
        };
        let Some(platform) = Platform::current() else {
            self.error(LAUNCHER_ID.into(), "Unsupported platform for automatic update.".into());
            return;
        };
        let (Some(http), Some(paths)) = (self.http.clone(), self.paths.clone()) else {
            self.error(LAUNCHER_ID.into(), "Secure connections are not available on this computer.".into());
            return;
        };
        let (tx, rx) = mpsc::channel();
        let wake = self.wake.clone();
        let stop = crate::http::Stop::default();
        if std::thread::Builder::new()
            .name("pupster-self-update".into())
            .spawn(move || {
                let mut phase = |p: JobPhase| {
                    let _ = tx.send(Event::Progress { app: LAUNCHER_ID.to_string(), phase: p });
                    wake();
                };
                let last = || Ok(());
                let res = crate::self_update::update(&install, &release, platform, &http, &paths, &stop, &mut phase, &last);
                match res {
                    Ok(()) => {
                        let _ = tx.send(Event::LauncherRestarting);
                    }
                    Err(e) => {
                        let _ = tx.send(Event::JobFinished { app: LAUNCHER_ID.to_string(), result: Err(e) });
                    }
                }
                wake();
            })
            .is_ok()
        {
            self.self_update_rx = Some(rx);
            self.events.push(Event::Progress { app: LAUNCHER_ID.to_string(), phase: JobPhase::Downloading { done: 0, total: 0 } });
            (self.wake)();
        }
    }

    fn error(&mut self, app: String, why: String) {
        self.events.push(Event::JobFinished { app, result: Err(why) });
        (self.wake)();
    }
}

fn allowed_pupster_url(url: &str) -> bool {
    url.starts_with("https://www.pupster.co.nz/")
        || url.starts_with("https://pupster.co.nz/")
        || url.starts_with("https://github.com/pupster-nz/")
}

/// Parse a Pupster Launcher update manifest JSON. Every asset must use HTTPS on
/// an authorised Pupster origin and carry a 64-character hex SHA-256 checksum.
pub(crate) fn parse_launcher_update(body: &str) -> Option<Release> {
    let manifest: UpdateManifest = serde_json::from_str(body).ok()?;
    let ver = version::parse(&manifest.tag)?;
    let mut assets = Vec::new();
    for a in manifest.assets {
        let valid_sha = a.sha256.len() == 64 && a.sha256.bytes().all(|b| b.is_ascii_hexdigit());
        if valid_sha && allowed_pupster_url(&a.url) && pupster_launcher_core::release::valid_file_name(&a.name) {
            assets.push(Asset { name: a.name, size: a.size, url: a.url, sha256: Some(a.sha256.to_ascii_lowercase()) });
        }
    }
    if assets.is_empty() {
        return None;
    }
    let html_url = if allowed_pupster_url(&manifest.html_url) { manifest.html_url } else { "https://www.pupster.co.nz/".into() };
    Some(Release {
        tag: manifest.tag,
        version: Some(ver),
        name: if manifest.name.is_empty() { "Pupster Launcher".into() } else { manifest.name },
        published_at: manifest.published_at,
        html_url,
        notes: manifest.notes.chars().take(16 * 1024).collect(),
        prerelease: false,
        assets,
    })
}

/// No absolute paths, parent traversal or symlinks escaping the suite folder.
fn contained_path(root: &Path, relative: &str) -> Option<PathBuf> {
    let rel = Path::new(relative);
    if rel.as_os_str().is_empty() || rel.components().any(|c| !matches!(c, Component::Normal(_))) {
        return None;
    }
    let root = root.canonicalize().ok()?;
    let candidate = root.join(rel).canonicalize().ok()?;
    candidate.starts_with(&root).then_some(candidate)
}

impl Backend for PupsterBackend {
    fn send(&mut self, command: Command) {
        match command {
            Command::Detect | Command::CheckForUpdates { .. } => self.scan(),
            Command::Launch { app } => {
                let result = self.selected(&app).and_then(|(def, installed)| crate::install::launch(def, &installed));
                if let Err(e) = result {
                    self.error(app, e);
                }
            }
            Command::Reveal { app } => {
                let result = self.selected(&app).and_then(|(_, i)| crate::process::reveal(Path::new(&i.location)));
                if let Err(e) = result {
                    self.error(app, e);
                }
            }
            Command::Install { app } => self.start_install(app),
            Command::Uninstall { app } => {
                self.error(app, "App removal is not enabled in this first local package installer. Your data and installed app were kept.".into())
            }
            Command::UpdateLauncher => self.start_self_update(),
            Command::Configure(_) | Command::Pause { .. } | Command::Cancel { .. } => {}
        }
    }

    fn poll(&mut self) -> Vec<Event> {
        let completed = self.pending.as_ref().and_then(|(app, receiver)| match receiver.try_recv() {
            Ok(result) => Some((app.clone(), result)),
            Err(mpsc::TryRecvError::Disconnected) => {
                Some((app.clone(), Err("The install worker stopped. Restart Pupster Launcher to recover the previous installation.".into())))
            }
            Err(mpsc::TryRecvError::Empty) => None,
        });
        if let Some((app, result)) = completed {
            self.pending = None;
            self.events.push(Event::JobFinished { app, result: result.map(|()| "Installed".to_string()) });
            self.scan();
        }
        if let Some(rx) = &self.update_check_rx {
            match rx.try_recv() {
                Ok(Some(release)) => {
                    self.update_check_rx = None;
                    self.launcher_release = Some(release.clone());
                    self.events.push(Event::LauncherUpdate(release));
                }
                Ok(None) | Err(mpsc::TryRecvError::Disconnected) => {
                    self.update_check_rx = None;
                }
                Err(mpsc::TryRecvError::Empty) => {}
            }
        }
        if let Some(rx) = &self.self_update_rx {
            let mut finished = false;
            while let Ok(ev) = rx.try_recv() {
                if matches!(ev, Event::LauncherRestarting | Event::JobFinished { .. }) {
                    finished = true;
                }
                self.events.push(ev);
            }
            if finished {
                self.self_update_rx = None;
            }
        }
        std::mem::take(&mut self.events)
    }

    fn capabilities(&self) -> Capabilities {
        Capabilities {
            manage_apps: true,
            self_update: self.self_install.is_some(),
            reveal_label: if cfg!(target_os = "macos") {
                "Show in Finder"
            } else if cfg!(windows) {
                "Show in Explorer"
            } else {
                "Show in folder"
            },
        }
    }

    fn platform(&self) -> Option<Platform> {
        Platform::current()
    }
    fn now(&self) -> i64 {
        crate::now()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn test_backend(root: PathBuf) -> PupsterBackend {
        PupsterBackend {
            root: Some(root),
            events: Vec::new(),
            wake: Arc::new(|| {}),
            pending: None,
            self_install: None,
            http: None,
            paths: None,
            launcher_release: None,
            update_check_rx: None,
            self_update_rx: None,
            enable_remote_check: false,
        }
    }

    #[test]
    fn an_existing_app_in_its_standard_home_survives_a_missing_manifest_entry() {
        let dir = tempfile::tempdir().unwrap();
        std::fs::create_dir_all(dir.path().join("Apps/Pupster Photo.app/Contents")).unwrap();
        std::fs::write(dir.path().join("Apps/Pupster Photo.app/Contents/Info.plist"), b"test").unwrap();
        std::fs::write(dir.path().join("suite.json"), br#"{"apps":{}}"#).unwrap();
        let mut backend = test_backend(dir.path().into());
        backend.send(Command::Detect);
        assert!(backend.poll().iter().any(|e| matches!(e, Event::Detected { app, installed: Some(_) } if app == "pupster-photo")));
        std::fs::remove_dir_all(dir.path().join("Apps/Pupster Photo.app")).unwrap();
        backend.send(Command::Detect);
        assert!(backend.poll().iter().any(|e| matches!(e, Event::Detected { app, installed: None } if app == "pupster-photo")));
    }

    #[test]
    fn local_apps_survive_folder_moves_and_reject_escape_paths() {
        let dir = tempfile::tempdir().unwrap();
        std::fs::write(dir.path().join("photo"), b"test").unwrap();
        assert!(contained_path(dir.path(), "photo").is_some());
        for bad in ["../photo", "/photo", "", "./photo"] {
            assert!(contained_path(dir.path(), bad).is_none());
        }
    }

    #[test]
    fn scanning_local_manifest_reports_the_installed_version_and_supports_update_manifest() {
        let dir = tempfile::tempdir().unwrap();
        std::fs::write(dir.path().join("photo"), b"test").unwrap();
        std::fs::write(dir.path().join("suite.json"), br#"{"apps":{"pupster-photo":{"path":"photo","version":"0.8.2"}}}"#).unwrap();
        let mut backend = test_backend(dir.path().into());
        backend.send(Command::Detect);
        let events = backend.poll();
        assert!(
            events
                .iter()
                .any(|e| matches!(e, Event::Detected { app, installed: Some(i) } if app == "pupster-photo" && i.version == version::parse("0.8.2")))
        );
        let sha = "a".repeat(64);
        let json = format!(
            r#"{{"tag":"0.8.0","name":"Pupster Launcher 0.8.0","notes":"IT Services release","html_url":"https://www.pupster.co.nz/","assets":[{{"name":"pupster-launcher-0.8.0-macos-universal.dmg","size":1234,"url":"https://www.pupster.co.nz/updates/pupster-launcher-0.8.0-macos-universal.dmg","sha256":"{sha}"}}]}}"#
        );
        let parsed = parse_launcher_update(&json).unwrap();
        assert_eq!(parsed.tag, "0.8.0");
        assert_eq!(parsed.assets.len(), 1);
        // Untrusted origin is rejected.
        let bad_json = json.replace("https://www.pupster.co.nz/updates/", "https://evil.example/");
        assert!(parse_launcher_update(&bad_json).is_none());
    }

    #[test]
    fn pos_is_detected_only_inside_the_suite() {
        let dir = tempfile::tempdir().unwrap();
        std::fs::create_dir_all(dir.path().join("Apps/Pupster POS.app")).unwrap();
        std::fs::write(dir.path().join("suite.json"), br#"{"apps":{"pupster-pos":{"path":"Apps/Pupster POS.app","version":"0.1.0"}}}"#).unwrap();
        let backend = test_backend(dir.path().into());
        let (app, installed) = backend.selected("pupster-pos").unwrap();
        assert_eq!(app.name, "Pupster POS");
        assert!(Path::new(&installed.location).starts_with(dir.path().canonicalize().unwrap()));
        std::fs::remove_dir(dir.path().join("Apps/Pupster POS.app")).unwrap();
        assert!(backend.selected("pupster-pos").is_err());
    }

    #[test]
    fn hq_is_detected_only_from_the_bundled_app() {
        let dir = tempfile::tempdir().unwrap();
        std::fs::create_dir_all(dir.path().join("Apps/Pupster HQ.app")).unwrap();
        std::fs::write(dir.path().join("suite.json"), br#"{"apps":{"pupster-hq":{"path":"Apps/Pupster HQ.app","version":"1.3.0"}}}"#).unwrap();
        let backend = test_backend(dir.path().into());
        let (app, installed) = backend.selected("pupster-hq").unwrap();
        assert_eq!(app.name, "Pupster HQ");
        assert!(Path::new(&installed.location).starts_with(dir.path().canonicalize().unwrap()));
        std::fs::remove_dir(dir.path().join("Apps/Pupster HQ.app")).unwrap();
        assert!(backend.selected("pupster-hq").is_err());
    }

    #[test]
    fn assistant_is_detected_only_from_its_local_bundle() {
        let dir = tempfile::tempdir().unwrap();
        std::fs::create_dir_all(dir.path().join("Apps/Pupster Assistant.app")).unwrap();
        std::fs::write(dir.path().join("suite.json"), br#"{"apps":{"pupster-assistant":{"path":"Apps/Pupster Assistant.app","version":"0.1.0"}}}"#)
            .unwrap();
        let backend = test_backend(dir.path().into());
        let (app, installed) = backend.selected("pupster-assistant").unwrap();
        assert_eq!(app.name, "Pupster Assistant");
        assert!(Path::new(&installed.location).starts_with(dir.path().canonicalize().unwrap()));
        std::fs::remove_dir(dir.path().join("Apps/Pupster Assistant.app")).unwrap();
        assert!(backend.selected("pupster-assistant").is_err());
    }
}
