//! The Pupster App Suite: all twenty-two apps the launcher knows about.
//!
//! The list is data so a later version can fetch it from an API; [`SUITE`] is the built-in copy.
//!
//! Text here is English, the source the UI translates from: each `tagline` has a catalog row
//! keyed by the app id (`tr_ctx(app.id, app.tagline)` in `ui-egui`).

use serde::{Deserialize, Serialize};

/// Pupster distribution version, shared by the screen, diagnostics and instance handover.
pub const PUPSTER_VERSION: &str = "0.7.0";

/// Which generation of the suite an app belongs to.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum AppGroup {
    /// The seven original apps, each with a page on pupster.co.nz.
    Classic,
    /// The five apps added after them.
    New,
}

impl AppGroup {
    pub fn label(self) -> &'static str {
        match self {
            Self::Classic => "Classic",
            Self::New => "New",
        }
    }
}

/// One app in the suite.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct PupsterApp {
    /// Machine name: repo, binary, package and asset stem (`pupster-photo`).
    pub id: &'static str,
    /// Display name (`Pupster Photo`).
    pub name: &'static str,
    /// What it's for, in a few words (English; the UI translates it by app id).
    pub tagline: &'static str,
    /// The familiar app it reimplements, for orientation.
    pub like: &'static str,
    pub group: AppGroup,
    /// Brand colour (sRGB), for surfaces: pupster.co.nz's `--app`.
    pub color: [u8; 3],
    /// The brand colour for text on a light background (the site's light `--app-ink`).
    pub ink_light: [u8; 3],
    /// The brand colour for text on a dark background (the site's dark `--app-ink`).
    pub ink_dark: [u8; 3],
    /// GitHub `owner/repo`.
    pub repo: &'static str,
    /// Older names its release assets may carry.
    pub former_ids: &'static [&'static str],
}

impl PupsterApp {
    /// The product it's inspired by, with its registered-trademark sign (`Adobe Photoshop®`).
    pub fn inspired_by(&self) -> String {
        if self.like.is_empty() { String::new() } else { format!("{}®", self.like) }
    }

    /// `co.nz.pupster.<id>`: macOS bundle id, Flatpak id and Linux desktop-file id.
    pub fn bundle_id(&self) -> String {
        format!("co.nz.pupster.{}", self.id.strip_prefix("pupster-").unwrap_or(self.id))
    }

    pub fn releases_url(&self) -> String {
        format!("https://github.com/{}/releases", self.repo)
    }

    pub fn repo_url(&self) -> String {
        format!("https://github.com/{}", self.repo)
    }

    /// The app's page on pupster.co.nz (classic apps only).
    pub fn website(&self) -> Option<String> {
        (self.group == AppGroup::Classic).then(|| format!("https://www.pupster.co.nz/contact?app={}", self.id))
    }

    /// Asset stems this app's releases may use, current first.
    pub fn stems(&self) -> impl Iterator<Item = &'static str> + '_ {
        std::iter::once(self.id).chain(self.former_ids.iter().copied())
    }

    pub fn by_id(id: &str) -> Option<&'static PupsterApp> {
        SUITE.iter().find(|a| a.id == id)
    }
}

const fn app(
    id: &'static str,
    name: &'static str,
    tagline: &'static str,
    like: &'static str,
    group: AppGroup,
    [color, ink_light, ink_dark]: [[u8; 3]; 3],
    repo: &'static str,
) -> PupsterApp {
    PupsterApp { id, name, tagline, like, group, color, ink_light, ink_dark, repo, former_ids: &[] }
}

/// The Pupster App Suite, in display order: the seven classic apps, then the five new ones.
pub const SUITE: [PupsterApp; 22] = [
    app(
        "pupster-photo",
        "Pupster Photo",
        "Image editing",
        "Adobe Photoshop",
        AppGroup::Classic,
        [[0, 158, 216], [14, 103, 139], [103, 192, 228]],
        "pupster-nz/pupster-photo",
    ),
    app(
        "pupster-vector",
        "Pupster Vector",
        "Vector illustration",
        "Adobe Illustrator",
        AppGroup::Classic,
        [[243, 154, 21], [159, 100, 22], [248, 189, 111]],
        "pupster-nz/pupster-vector",
    ),
    app(
        "pupster-film",
        "Pupster Film",
        "Video editing, color and sound",
        "Adobe Premiere Pro",
        AppGroup::Classic,
        [[124, 71, 223], [76, 53, 141], [165, 142, 230]],
        "pupster-nz/pupster-film",
    ),
    app(
        "pupster-light",
        "Pupster Light",
        "Photo library and raw development",
        "Adobe Lightroom",
        AppGroup::Classic,
        [[0, 187, 167], [22, 117, 105], [111, 206, 194]],
        "pupster-nz/pupster-light",
    ),
    app(
        "pupster-pdf",
        "Pupster PDF",
        "Reading, organizing and protecting PDFs",
        "Adobe Acrobat",
        AppGroup::Classic,
        [[237, 51, 75], [148, 46, 46], [237, 135, 135]],
        "pupster-nz/pupster-pdf",
    ),
    app(
        "pupster-effects",
        "Pupster Effects",
        "Motion graphics and visual effects",
        "Adobe After Effects",
        AppGroup::Classic,
        [[181, 83, 223], [121, 65, 143], [210, 154, 232]],
        "pupster-nz/pupster-effects",
    ),
    app(
        "pupster-design",
        "Pupster Design",
        "Page layout and publishing",
        "Adobe InDesign",
        AppGroup::Classic,
        [[232, 55, 149], [143, 50, 96], [232, 139, 185]],
        "pupster-nz/pupster-design",
    ),
    app(
        "pupster-writer",
        "Pupster Writer",
        "Writing and document design",
        "Microsoft Word",
        AppGroup::New,
        [[40, 117, 213], [26, 76, 138], [115, 165, 227]],
        "pupster-nz/pupster-writer",
    ),
    app(
        "pupster-slides",
        "Pupster Slides",
        "Presentations and slide shows",
        "Microsoft PowerPoint",
        AppGroup::New,
        [[231, 124, 50], [150, 80, 32], [239, 169, 121]],
        "pupster-nz/pupster-slides",
    ),
    app(
        "pupster-sheets",
        "Pupster Sheets",
        "Spreadsheets and data",
        "Microsoft Excel",
        AppGroup::New,
        [[38, 150, 91], [24, 97, 59], [113, 186, 148]],
        "pupster-nz/pupster-sheets",
    ),
    app(
        "pupster-cad",
        "Pupster CAD",
        "Computer-aided design and drafting",
        "Autodesk AutoCAD",
        AppGroup::New,
        [[83, 122, 153], [53, 79, 99], [142, 168, 188]],
        "pupster-nz/pupster-cad",
    ),
    app(
        "pupster-sound",
        "Pupster Sound",
        "Recording, editing and mixing audio",
        "Avid Pro Tools",
        AppGroup::New,
        [[36, 184, 201], [23, 119, 130], [112, 208, 219]],
        "pupster-nz/pupster-sound",
    ),
    app(
        "pupster-ocr",
        "Pupster OCR",
        "Extract text from scans, images and PDFs",
        "",
        AppGroup::New,
        [[0, 137, 123], [0, 99, 89], [96, 214, 198]],
        "",
    ),
    app(
        "pupster-hq",
        "Pupster HQ",
        "Teams, projects, approvals and accounting",
        "",
        AppGroup::New,
        [[245, 196, 36], [115, 83, 0], [255, 223, 112]],
        "",
    ),
    app("pupster-pos", "Pupster POS", "Products, tickets and sales", "", AppGroup::New, [[37, 99, 235], [30, 64, 175], [147, 180, 253]], ""),
    app(
        "pupster-assistant",
        "Pupster Assistant",
        "Sprocket, your local help companion",
        "",
        AppGroup::New,
        [[245, 174, 36], [119, 73, 0], [255, 216, 128]],
        "",
    ),
    app(
        "pupster-stream",
        "Pupster Stream",
        "Screen recording and live streaming",
        "",
        AppGroup::New,
        [[99, 102, 241], [112, 88, 0], [255, 232, 145]],
        "",
    ),
    app(
        "pupster-video",
        "Pupster Video",
        "Videos, music, subtitles and network streams",
        "",
        AppGroup::New,
        [[204, 74, 40], [126, 72, 0], [255, 210, 150]],
        "",
    ),
    app("pupster-paint", "Pupster Paint", "Draw, paint and resize shapes", "", AppGroup::New, [[157, 91, 255], [100, 55, 178], [197, 160, 255]], ""),
    app(
        "pupster-file-organiser",
        "Pupster File Organiser",
        "Sort files and keep original folder paths",
        "",
        AppGroup::New,
        [[255, 154, 50], [155, 76, 0], [255, 193, 125]],
        "",
    ),
    app(
        "pupster-recovery",
        "Pupster Recovery",
        "Recover and organise personal files",
        "",
        AppGroup::New,
        [[55, 201, 120], [8, 118, 56], [141, 233, 180]],
        "",
    ),
    app(
        "pupster-calculator",
        "Pupster Calculator",
        "Everyday calculations made simple",
        "",
        AppGroup::New,
        [[54, 140, 255], [26, 88, 184], [147, 190, 255]],
        "",
    ),
];

/// Shown wherever the products the apps are inspired by are named.
pub const TRADEMARK_NOTICE: &str = "Adobe, Photoshop, Illustrator, Premiere Pro, Lightroom, Acrobat, After Effects and InDesign are either \
registered trademarks or trademarks of Adobe in the United States and/or other countries. Microsoft, Word, PowerPoint and Excel are \
trademarks of the Microsoft group of companies. Autodesk and AutoCAD are registered trademarks or trademarks of Autodesk, Inc. Avid \
and Pro Tools are trademarks or registered trademarks of Avid Technology, Inc. All other trademarks are the property of their \
respective owners. These names are used only to describe what each Pupster App is for; the Pupster Suite is independent and is not \
affiliated with, sponsored by or endorsed by any of these companies.";

/// Pupster's website.
pub const WEBSITE_URL: &str = "https://www.pupster.co.nz/";
/// Pupster on GitHub: every Pupster App's source.
pub const GITHUB_URL: &str = "https://github.com/pupster-nz";
/// Pupster's social accounts: (service, URL). Shown as small icons, less prominent than Discord.
pub const SOCIAL: [(&str, &str); 0] = [];

/// The Pupster community on Discord.
pub const DISCORD_URL: &str = "https://www.pupster.co.nz/contact";

/// Pupster Launcher itself, described like a Pupster App so it can update itself with the same
/// machinery (asset names `pupster-launcher-<ver>-…`, bundle id `co.nz.pupster.launcher`,
/// `Pupster Launcher.app`). Not part of [`SUITE`].
pub const LAUNCHER: PupsterApp = app(
    "pupster-launcher",
    "Pupster Launcher",
    "Installs and updates the Pupster Suite",
    "",
    AppGroup::New,
    [[255, 207, 36], [165, 134, 23], [254, 223, 112]],
    "pupster-nz/pupster-launcher",
);

/// The launcher's own repo, checked so it can say when a newer launcher is out.
pub const LAUNCHER_REPO: &str = "pupster-nz/pupster-launcher";
/// The launcher's own asset stem.
pub const LAUNCHER_ID: &str = "pupster-launcher";

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn suite_has_unique_product_ids() {
        assert_eq!(SUITE.iter().filter(|a| a.group == AppGroup::Classic).count(), 7);
        assert_eq!(
            SUITE.iter().filter(|a| a.group == AppGroup::New).count(),
            SUITE.len() - SUITE.iter().filter(|a| a.group == AppGroup::Classic).count()
        );
        let mut ids: Vec<_> = SUITE.iter().map(|a| a.id).collect();
        ids.sort_unstable();
        ids.dedup();
        assert_eq!(ids.len(), SUITE.len());
        for a in &SUITE {
            if !a.repo.is_empty() {
                assert_eq!(a.repo, format!("pupster-nz/{}", a.id));
            }
            assert!(a.name.starts_with("Pupster "));
        }
    }

    #[test]
    fn every_inspiring_product_is_covered_by_the_trademark_notice() {
        for a in &SUITE {
            if a.like.is_empty() {
                continue;
            }
            assert!(a.inspired_by().ends_with('®'));
            // The company and the product name both appear in the notice.
            let (company, product) = a.like.split_once(' ').unwrap();
            assert!(TRADEMARK_NOTICE.contains(company), "{company}");
            assert!(TRADEMARK_NOTICE.contains(product), "{product}");
        }
    }

    #[test]
    fn pupster_pdf_stems_and_website() {
        let pdf = PupsterApp::by_id("pupster-pdf").unwrap();
        assert_eq!(pdf.stems().collect::<Vec<_>>(), ["pupster-pdf"]);
        assert_eq!(pdf.website().as_deref(), Some("https://www.pupster.co.nz/contact?app=pupster-pdf"));
        assert_eq!(PupsterApp::by_id("pupster-writer").unwrap().website(), None);
    }
}
