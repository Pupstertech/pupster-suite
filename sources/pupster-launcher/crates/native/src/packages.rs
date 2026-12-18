//! Reading system package lists (dpkg, rpm, pacman, Flatpak) and matching them to Pupster Apps.
//!
//! Pure functions over the tools' text output, so they're tested on every platform; only Linux
//! runs the tools (`detect::linux`).

use pupster_launcher_core::{InstallSource, PupsterApp, version};

/// One installed package that belongs to a Pupster App.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Package {
    pub manager: InstallSource,
    /// The package's name (`pupster-photo-bin`) or Flatpak app id.
    pub name: String,
    /// As the package manager reports it (`0.5.0-1`); empty when it doesn't say.
    pub version: String,
}

/// `dpkg-query -W -f '${Package}|${db:Status-Status}|${Version}\n'`: installed packages only.
pub fn parse_dpkg(text: &str) -> Vec<(String, String)> {
    text.lines()
        .filter_map(|line| {
            let mut f = line.split('|');
            match (f.next(), f.next(), f.next()) {
                (Some(name), Some("installed"), Some(ver)) => {
                    let name = name.split_once(':').map(|(n, _)| n).unwrap_or(name);
                    Some((name.to_string(), ver.to_string()))
                }
                _ => None,
            }
        })
        .collect()
}

/// `rpm -qa --qf '%{NAME}|%{VERSION}\n'`.
pub fn parse_rpm(text: &str) -> Vec<(String, String)> {
    text.lines().filter_map(|line| line.split_once('|').map(|(n, v)| (n.to_string(), v.to_string()))).collect()
}

/// `pacman -Q`: `name version` per line.
pub fn parse_pacman(text: &str) -> Vec<(String, String)> {
    text.lines()
        .filter_map(|line| {
            let mut f = line.split_whitespace();
            Some((f.next()?.to_string(), f.next()?.to_string()))
        })
        .collect()
}

/// `flatpak list --app --columns=application,version`: the version column is often empty for
/// bundles built from a release tarball.
pub fn parse_flatpak_list(text: &str) -> Vec<(String, String)> {
    text.lines()
        .filter_map(|line| {
            let mut f = line.split('\t');
            let id = f.next()?.trim();
            (!id.is_empty()).then(|| (id.to_string(), f.next().unwrap_or("").trim().to_string()))
        })
        .collect()
}

/// The `Version:` line of `flatpak info <id>`.
pub fn parse_flatpak_info(text: &str) -> Option<String> {
    text.lines().find_map(|l| l.trim().strip_prefix("Version:").map(|v| v.trim().to_string())).filter(|v| !v.is_empty())
}

/// The package names a Pupster App may be installed under with `manager`. On Arch the AUR carries
/// each app three ways: built from source (`pupster-photo`), the release binary (`pupster-photo-bin`)
/// and the latest commit (`pupster-photo-git`). Debian and RPM packages may use either the short stem
/// (`pupster-photo`) or the reverse-DNS bundle id (`co.nz.pupster.photo`).
pub fn candidate_names(app: &PupsterApp, manager: InstallSource) -> Vec<String> {
    match manager {
        InstallSource::Flatpak => vec![app.bundle_id()],
        InstallSource::Pacman => {
            app.stems().flat_map(|s| [s.to_string(), format!("{s}-bin"), format!("{s}-git")]).chain(std::iter::once(app.bundle_id())).collect()
        }
        InstallSource::Deb | InstallSource::Rpm => app.stems().map(str::to_string).chain(std::iter::once(app.bundle_id())).collect(),
        _ => app.stems().map(str::to_string).collect(),
    }
}

/// The package of `app` among `installed`, preferring the manager listed first in `order`.
pub fn find<'a>(app: &PupsterApp, installed: &'a [Package], order: &[InstallSource]) -> Option<&'a Package> {
    order.iter().find_map(|manager| {
        let names = candidate_names(app, *manager);
        names.iter().find_map(|n| installed.iter().find(|p| p.manager == *manager && p.name == *n))
    })
}

/// A package's version, read the package-manager way (`0.5.0-1` is 0.5.0).
pub fn version_of(p: &Package) -> Option<version::Version> {
    version::parse_package(&p.version)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn pkgs(manager: InstallSource, list: Vec<(String, String)>) -> Vec<Package> {
        list.into_iter().map(|(name, version)| Package { manager, name, version }).collect()
    }

    #[test]
    fn reads_each_package_managers_listing() {
        assert_eq!(
            parse_dpkg("pupster-photo|installed|0.5.0-1\npupster-photo:amd64|installed|0.6.0-1\npupster-writer|config-files|0.3.0-1\n"),
            [("pupster-photo".into(), "0.5.0-1".into()), ("pupster-photo".into(), "0.6.0-1".into())]
        );
        assert_eq!(parse_rpm("pupster-sheets|0.3.0\n"), [("pupster-sheets".into(), "0.3.0".into())]);
        assert_eq!(parse_pacman("pupster-photo-bin 0.5.0-1\nlinux 6.11.1.arch1-1\n").len(), 2);
        assert_eq!(
            parse_flatpak_list("co.nz.pupster.writer\t\nco.nz.pupster.cad\t0.3.0\n"),
            [("co.nz.pupster.writer".into(), String::new()), ("co.nz.pupster.cad".into(), "0.3.0".into())]
        );
        let info = "\nPupster Writer - Word processor\n\n          ID: co.nz.pupster.writer\n     Version: 0.3.0\n      Branch: master\n";
        assert_eq!(parse_flatpak_info(info).as_deref(), Some("0.3.0"));
        assert_eq!(parse_flatpak_info("Version: \n"), None);
    }

    #[test]
    fn candidate_names_cover_bundle_ids_for_deb_rpm_and_pacman() {
        let photo = PupsterApp::by_id("pupster-photo").unwrap();
        let deb_names = candidate_names(photo, InstallSource::Deb);
        assert!(deb_names.contains(&"pupster-photo".to_string()));
        assert!(deb_names.contains(&"co.nz.pupster.photo".to_string()));

        let rpm_names = candidate_names(photo, InstallSource::Rpm);
        assert!(rpm_names.contains(&"pupster-photo".to_string()));
        assert!(rpm_names.contains(&"co.nz.pupster.photo".to_string()));

        let pacman_names = candidate_names(photo, InstallSource::Pacman);
        assert!(pacman_names.contains(&"pupster-photo".to_string()));
        assert!(pacman_names.contains(&"pupster-photo-bin".to_string()));
        assert!(pacman_names.contains(&"co.nz.pupster.photo".to_string()));
    }

    #[test]
    fn finds_aur_packages_in_every_flavour() {
        let photo = PupsterApp::by_id("pupster-photo").unwrap();
        let pdf = PupsterApp::by_id("pupster-pdf").unwrap();
        let installed =
            pkgs(InstallSource::Pacman, parse_pacman("linux 6.11.1.arch1-1\npupster-photo-git 0.3.0.r47.g47f9306-1\npupster-pdf-bin 0.2.1-1\n"));
        let hit = find(photo, &installed, &[InstallSource::Pacman]).unwrap();
        assert_eq!(hit.name, "pupster-photo-git");
        assert_eq!(version_of(hit).unwrap().to_string(), "0.3.0");
        // Pupster PDF under its old name.
        assert_eq!(find(pdf, &installed, &[InstallSource::Pacman]).unwrap().name, "pupster-pdf-bin");
        assert!(find(PupsterApp::by_id("pupster-writer").unwrap(), &installed, &[InstallSource::Pacman]).is_none());
    }

    #[test]
    fn prefers_managers_in_order_and_reads_revisions() {
        let photo = PupsterApp::by_id("pupster-photo").unwrap();
        let mut installed = pkgs(InstallSource::Deb, parse_dpkg("pupster-photo|installed|0.5.0-1\n"));
        installed.extend(pkgs(InstallSource::Flatpak, parse_flatpak_list("co.nz.pupster.photo\t0.4.0\n")));
        let hit = find(photo, &installed, &[InstallSource::Deb, InstallSource::Flatpak]).unwrap();
        assert_eq!(hit.manager, InstallSource::Deb);
        // 0.5.0-1 is the 0.5.0 release, not a pre-release of it.
        assert_eq!(version_of(hit).unwrap().to_string(), "0.5.0");
        assert_eq!(find(photo, &installed, &[InstallSource::Flatpak]).unwrap().version, "0.4.0");
    }
}
