# Pupster distribution notice

This is an independently branded Pupster distribution of Pupster Launcher. The original application was developed by its upstream contributors, not written from scratch by Pupster. Original authorship, copyright, licence texts, document engines and source links are retained. See PUPSTER-CHANGES.md and the root START-HERE.md for this distribution.

<p align="center">
  <a href="https://www.pupster.co.nz/">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="docs/brand/pupster-logo-white.svg">
      <img alt="Pupster" src="docs/brand/pupster-logo.svg" width="200">
    </picture>
  </a>
</p>

<h1 align="center">Pupster Launcher</h1>

<p align="center">
  <b>One place to install, update and open every app in the Pupster Suite, rebuilt in pure Rust.</b><br>
  Pupster Photo, Pupster Light, Pupster Film, Pupster Design, Pupster Vector, Pupster PDF, Pupster Effects, Pupster Writer,<br>
  Pupster Slides, Pupster Sheets, Pupster CAD and Pupster Sound: the right build for your computer, kept up to date.
</p>

<p align="center">
  <img alt="100% Rust" src="https://img.shields.io/badge/100%25-Rust-b7410e?style=flat-square&logo=rust">
  <img alt="macOS · Windows · Linux · FreeBSD · Web" src="https://img.shields.io/badge/macOS%20%C2%B7%20Windows%20%C2%B7%20Linux%20%C2%B7%20FreeBSD%20%C2%B7%20Web-native-26282e?style=flat-square">
  <img alt="License: MIT OR Apache-2.0" src="https://img.shields.io/badge/license-MIT%20%2F%20Apache--2.0-3a3a3a?style=flat-square">
  <img alt="Status: early alpha" src="https://img.shields.io/badge/status-early%20alpha-d69e2e?style=flat-square">
</p>

<p align="center">
  <a href="https://www.pupster.co.nz/contact"><img alt="Contact Pupster" src="https://img.shields.io/badge/Join%20us%20on%20Support-5865F2?style=for-the-badge&logo=discord&logoColor=white" height="40"></a>
</p>

<p align="center">
  <a href="https://pupster.co.nz"><b>Download Pupster Launcher</b></a> ·
  <a href="https://www.pupster.co.nz/">Pupster</a> ·
  <a href="https://www.pupster.co.nz/">The Pupster Suite</a>
</p>

> [!NOTE]
> **Pupster is a community of artists from all walks of life.** Painters, photographers,
> filmmakers, illustrators, designers, animators, hobbyists, and people who picked up a pencil
> last week. If you make things, you're one of us. **[Come say hi on Support](https://www.pupster.co.nz/contact

<p align="center">
  <a href="#what-it-does">What it does</a> ·
  <a href="#features">Features</a> ·
  <a href="#downloads">Downloads</a> ·
  <a href="#build-from-source">Build from source</a> ·
  <a href="#the-pupster-app-suite">Pupster Suite</a> ·
  <a href="https://www.pupster.co.nz/contact">Support</a>
</p>

<p align="center">
  <img src="docs/screenshots/pupster-launcher-grid.png" alt="Pupster Launcher on macOS in the grid view (dark theme): a card for each Pupster App with its icon, status, version, release date and an Install or Open button, grouped into classic and new apps" width="900">
</p>
<p align="center">
  <img src="docs/screenshots/pupster-launcher-table.png" alt="The same apps in the table view (light theme), with columns for what each app is inspired by, its status, installed and latest versions, and release date" width="900"><br>
  <sub>Switch between the grid and a sortable table.</sub>
</p>

## What it does

The Pupster apps each ship their own builds for every platform. Pupster Launcher saves you from
hunting through a dozen release pages: it lists every app in the suite, shows which ones you have
and which version, installs the right build for your operating system and processor, and tells
you when an update is out. It is a small native app that can sit in your menu bar or system tray.

## Features

<table>
  <tr>
    <td width="33%" valign="top">
      <h3>📦 Install in one click</h3>
      Picks the right download for your OS and CPU (DMG, MSI, AppImage, .deb, .rpm and more), checks it against the release's SHA-256 checksums and installs it.
    </td>
    <td width="33%" valign="top">
      <h3>🔄 Stay up to date</h3>
      Checks each app's GitHub releases and updates the ones you have. A notification tells you when there's something new.
    </td>
    <td width="33%" valign="top">
      <h3>🧭 Always at hand</h3>
      Opens any Pupster app from one window, or from the tray and menu-bar icon. Native egui, no Electron, no web view.
    </td>
  </tr>
</table>

The web version shows the same catalog in the browser, with the latest download for each app.

## Interface languages

The interface is in English, Brazilian Portuguese (Português (Brasil)), French (Français), German
(Deutsch), Russian (Русский) or Simplified Chinese (简体中文). **Auto**, the default, follows the
system or browser language; **Settings → Language** picks one and switches at once, and the choice
is kept between runs. German locales (`de-DE`, `de-AT`, `de-CH`, `de_DE.UTF-8`…) select German,
French ones (`fr-FR`, `fr-CA`…) French, and Portuguese ones (`pt-BR`, and `pt-PT` too, for now)
Brazilian Portuguese. Simplified Chinese locales (`zh-CN`, `zh-SG`, `zh-Hans`, and POSIX forms such
as `zh_CN.UTF-8`) select Chinese; Traditional Chinese ones don't. To try a language without changing
the setting, start the desktop app with `PUPSTER_LAUNCHER_LOCALE=pt-BR`, or add `?lang=ru` to the
web address.

Chinese is drawn with the system's own Chinese font (PingFang on macOS, Microsoft YaHei on
Windows, Noto Sans CJK or WenQuanYi on Linux and FreeBSD). Where there is none, and in the web
version, the interface stays in English and Settings says why. Product names and release notes
stay as published; text without a translation falls back to English.

## Where apps are installed

Pupster Launcher installs each app where your system normally keeps applications, using the
app's official release package, so an app installed by the launcher is the same as one you
installed by hand (and the launcher finds apps you installed yourself):

| System | Where | How |
|---|---|---|
| macOS | `/Applications/<App>.app` | Copied from the signed, notarized release DMG |
| Windows | `C:\Program Files\<App>` | The release MSI, through Windows Installer (with Start menu entry and Apps & features entry) |
| Linux | `/usr/bin`, `/usr/share/applications` | The release `.deb` (apt) or `.rpm` (dnf, zypper), with your system's password prompt. Without those, a Flatpak, or an AppImage in `~/Applications` |
| FreeBSD | `/usr/local` | The release tree, with a password prompt (polkit); `~/.local` when polkit isn't installed |

Pupster Launcher keeps itself current too: when a new version is out, **Update and restart**
downloads it, verifies it, puts it where this copy is installed (the `.app`, the Windows Installer
package or portable folder, the AppImage, or the `.deb`/`.rpm`) and reopens it.

Updates use the same format an app was installed with. Every download is checked against the
release's published SHA-256 before it is installed, and a running app is never replaced.

## Downloads

Download the build for your computer from the [latest release](https://pupster.co.nz), or browse [all releases](https://pupster.co.nz). Every release has a `SHA256SUMS.txt` to check the files against. `<ver>` is the version number, for example `0.1.0`.

**Windows** (10 and 11)

| File | What it is |
|---|---|
| `pupster-launcher-<ver>-windows-x64.msi` | Installer for most PCs (Intel and AMD, 64-bit). Installs for the current user, no admin rights needed |
| `pupster-launcher-<ver>-windows-arm64.msi` | Installer for Windows on Arm (Snapdragon and other Arm PCs) |
| `pupster-launcher-<ver>-windows-x86.msi` | Installer for 32-bit Windows |
| `pupster-launcher-<ver>-windows-{x64,arm64,x86}-portable.zip` | No install: unzip and run `pupster-launcher.exe`. Keeps its settings in the folder |

**macOS** (11 Big Sur or later)

| File | What it is |
|---|---|
| `pupster-launcher-<ver>-macos-universal.dmg` | Universal app for Apple silicon and Intel Macs, signed and notarized. Drag Pupster Launcher to Applications |

**Linux** (x86_64 and aarch64; glibc 2.35 or newer, e.g. Ubuntu 22.04+, Debian 12+, Fedora 36+)

| File | What it is |
|---|---|
| `pupster-launcher-<ver>-linux-{x86_64,aarch64}.AppImage` | Runs on almost any distro without installing; `chmod +x` and run. The `.AppImage.zsync` beside it lets AppImageUpdate fetch only what changed |
| `pupster-launcher-<ver>-linux-{x86_64,aarch64}.deb` | Debian, Ubuntu, Mint, Pop!_OS: `sudo apt install ./pupster-launcher-…deb` |
| `pupster-launcher-<ver>-linux-{x86_64,aarch64}.rpm` | Fedora, openSUSE, RHEL: `sudo dnf install ./pupster-launcher-…rpm` |
| `pupster-launcher-<ver>-linux-{x86_64,aarch64}.flatpak` | Flatpak bundle: `flatpak install --user pupster-launcher-…flatpak`. Inside the sandbox the launcher can download apps but has limited power to install them on the host; prefer the AppImage, .deb or .rpm |
| `pupster-launcher-<ver>-linux-{x86_64,aarch64}.tar.gz` | Plain tree (`bin/`, `share/`) for everyone else and for scripts |

RISC-V (riscv64): `pupster-launcher-<ver>-linux-riscv64.{deb,rpm,tar.gz}`, built against Ubuntu 24.04 (needs glibc 2.39+).

The tray icon uses the StatusNotifierItem standard: KDE, Xfce, Cinnamon and most other desktops show it; on GNOME install the AppIndicator extension.

**FreeBSD** (14, x86_64)

| File | What it is |
|---|---|
| `pupster-launcher-<ver>-freebsd-x86_64.tar.gz` | A tree laid out like `/usr/local` |

```sh
pkg install libxkbcommon wayland libX11 libXcursor libXrandr libXi libxcb mesa-libs vulkan-loader fontconfig freetype2
tar -xzf pupster-launcher-<ver>-freebsd-x86_64.tar.gz --strip-components 1 -C /usr/local
pupster-launcher
```

**Web (WebAssembly)**

| File | What it is |
|---|---|
| `pupster-launcher-web-<ver>.zip` | The catalog as a static site you can host anywhere; see [`packaging/web/README.md`](packaging/web/README.md) |

## Build from source

You need a recent stable Rust (1.90 or newer). On Linux, install the windowing headers first
(Debian/Ubuntu: `sudo apt install libxkbcommon-dev libwayland-dev libx11-dev libxrandr-dev libxi-dev libgl1-mesa-dev`).

```sh
git clone https://pupster.co.nz
cd pupster-launcher
cargo run --release -p pupster-launcher   # the desktop app
cargo xtask ci                             # fmt, clippy, tests and the wasm check
```

The web version builds with [trunk](https://trunkrs.dev/):

```sh
rustup target add wasm32-unknown-unknown
cd apps/pupster-launcher-web && trunk serve
```

### Installing your own builds

To install and update the Pupster apps from checkouts on your machine instead of GitHub, clone them
next to this repo (`../pupster-photo`, `../pupster-writer`, …) and run:

```sh
cargo xtask local sync      # git pull every app, build and package each new version into ../local-mirror
cargo xtask local serve     # serve the builds and a release feed on http://127.0.0.1:8787/
PUPSTER_LAUNCHER_DOWNLOAD_BASE=http://127.0.0.1:8787/ cargo run --release -p pupster-launcher --features local-mirror
```

Run `sync` again whenever you want updates, or let the server do it: `cargo xtask local serve
--sync-every 1h` pulls and builds on that interval while it serves. An app is rebuilt when its
checkout's version isn't in the mirror yet (`--rebuild` forces it), and the launcher's next check
picks it up. Add `--every-commit` to build every new commit instead, as a dev version between
releases (`0.4.0` builds as `0.4.1-dev.<commit time>`), which the launcher offers as an update. While
`PUPSTER_LAUNCHER_DOWNLOAD_BASE` is set (loopback addresses only), the launcher asks only the
mirror, never GitHub. Only builds with the `local-mirror` feature read it; releases never have it. `cargo xtask local help` lists the options (`--only`, `--no-pull`, `--arch`, …).

New contributors and AI agents: start with [`AGENTS.md`](AGENTS.md). Release packaging lives in
[`packaging/`](packaging/) and [`.github/workflows/release.yml`](.github/workflows/release.yml).

> [!IMPORTANT]
> **Status:** Pupster Launcher is new and in early alpha. Expect rough edges, and please file
> issues (include your OS and which app you were installing) or tell us on
> [Support](https://www.pupster.co.nz/contact

## The Pupster Suite

Pupster Launcher installs the **Pupster Suite**: free, open-source creative tools from the
[Pupster](https://www.pupster.co.nz/ team, each written from scratch in Rust and each able to
stand on its own.

| | App | What it's for | Code | Learn more |
|:-:|---|---|---|---|
| <img src="https://raw.githubusercontent.com/pupster-nz/pupster-photo/main/assets/app-icon/hicolor/64x64/apps/co.nz.pupster.photo.png" alt="" width="32" height="32"> | **Pupster Photo** | Image editing: layers, masks, type and real PSD files | [GitHub](https://pupster.co.nz) | [Website](https://www.pupster.co.nz/ |
| <img src="https://raw.githubusercontent.com/pupster-nz/pupster-vector/main/assets/app-icon/hicolor/64x64/apps/co.nz.pupster.vector.png" alt="" width="32" height="32"> | **Pupster Vector** | Vector illustration | [GitHub](https://pupster.co.nz) | [Website](https://www.pupster.co.nz/ |
| <img src="https://raw.githubusercontent.com/pupster-nz/pupster-film/main/assets/app-icon/hicolor/64x64/apps/co.nz.pupster.film.png" alt="" width="32" height="32"> | **Pupster Film** | Video editing, color and sound | [GitHub](https://pupster.co.nz) | [Website](https://www.pupster.co.nz/ |
| <img src="https://raw.githubusercontent.com/pupster-nz/pupster-light/main/assets/app-icon/hicolor/64x64/apps/co.nz.pupster.light.png" alt="" width="32" height="32"> | **Pupster Light** | Photo library and raw development | [GitHub](https://pupster.co.nz) | [Website](https://www.pupster.co.nz/ |
| <img src="https://raw.githubusercontent.com/pupster-nz/pupster-pdf/main/assets/app-icon/hicolor/64x64/apps/co.nz.pupster.pdf.png" alt="" width="32" height="32"> | **Pupster PDF** | Reading, organizing and protecting PDFs | [GitHub](https://pupster.co.nz) | [Website](https://www.pupster.co.nz/ |
| <img src="https://raw.githubusercontent.com/pupster-nz/pupster-effects/main/assets/app-icon/hicolor/64x64/apps/co.nz.pupster.effects.png" alt="" width="32" height="32"> | **Pupster Effects** | Motion graphics and visual effects | [GitHub](https://pupster.co.nz) | [Website](https://www.pupster.co.nz/ |
| <img src="https://raw.githubusercontent.com/pupster-nz/pupster-design/main/assets/app-icon/hicolor/64x64/apps/co.nz.pupster.design.png" alt="" width="32" height="32"> | **Pupster Design** | Page layout and publishing | [GitHub](https://pupster.co.nz) | [Website](https://www.pupster.co.nz/ |
| <img src="https://raw.githubusercontent.com/pupster-nz/pupster-sheets/main/assets/app-icon/hicolor/64x64/apps/co.nz.pupster.sheets.png" alt="" width="32" height="32"> | **Pupster Sheets** | Spreadsheets and data | [GitHub](https://pupster.co.nz) | [Website](https://www.pupster.co.nz/ |
| <img src="https://raw.githubusercontent.com/pupster-nz/pupster-writer/main/assets/app-icon/hicolor/64x64/apps/co.nz.pupster.writer.png" alt="" width="32" height="32"> | **Pupster Writer** | Word processing and documents | [GitHub](https://pupster.co.nz) | [Releases](https://pupster.co.nz) |
| <img src="https://raw.githubusercontent.com/pupster-nz/pupster-slides/main/assets/app-icon/hicolor/64x64/apps/co.nz.pupster.slides.png" alt="" width="32" height="32"> | **Pupster Slides** | Presentations and slide decks | [GitHub](https://pupster.co.nz) | [Releases](https://pupster.co.nz) |
| <img src="https://raw.githubusercontent.com/pupster-nz/pupster-cad/main/assets/app-icon/hicolor/64x64/apps/co.nz.pupster.cad.png" alt="" width="32" height="32"> | **Pupster CAD** | Computer-aided design | [GitHub](https://pupster.co.nz) | [Releases](https://pupster.co.nz) |
| <img src="https://raw.githubusercontent.com/pupster-nz/pupster-sound/main/assets/app-icon/hicolor/64x64/apps/co.nz.pupster.sound.png" alt="" width="32" height="32"> | **Pupster Sound** | Audio recording and editing | [GitHub](https://pupster.co.nz) | [Releases](https://pupster.co.nz) |

And [**Pupster**](https://www.pupster.co.nz/ itself, our AI image and video studio for artists who want real control.

<br>

<p align="center">
  <a href="https://www.pupster.co.nz/contact"><img alt="Contact Pupster" src="https://img.shields.io/badge/Join%20us%20on%20Support-5865F2?style=for-the-badge&logo=discord&logoColor=white" height="40"></a>
</p>

<h3 align="center">Come make things with us</h3>

<p align="center">
  Our Support is where artists of every kind hang out: people who paint, shoot, draw, cut film,
  set type, and people still figuring out what they like to make. Share what you're working on,
  ask for help, tell us what's broken, or tell us what you wish these tools could do.
  Whatever your medium and however long you've been at it, you're welcome here.
</p>

<p align="center">
  <a href="https://www.pupster.co.nz/contact"><b>discord.gg/pupster</b></a> ·
  <a href="https://www.pupster.co.nz/">pupster.co.nz</a> ·
  <a href="https://www.pupster.co.nz/">The Pupster Suite</a> ·
  <a href="https://pupster.co.nz">Pupster Launcher</a>
</p>

---

## Thanks

The community built launchers for the Pupster Suite before we did, and Pupster Launcher learned a
lot from them. Thank you to their authors:

| Project | Author | What we learned from it |
|---|---|---|
| [Pupster Suite Updater](https://github.com/Lyraedan/Pupster-Suit-Updater) | [@Lyraedan](https://github.com/Lyraedan) | Noticing apps installed or removed outside the updater with a quiet background re-scan, detecting Arch and AUR installs through pacman, and a platform picker that lists the downloads for every OS |
| [pupstercenter](https://github.com/avokadosauce/pupstercenter) | [@avokadosauce](https://github.com/avokadosauce) | Finding the latest release without spending API quota (the `releases/latest` redirect plus `SHA256SUMS.txt`), and verifying every file |
| [PUPSTERSPACE](https://github.com/emircesur/PUPSTERSPACE) | [@emircesur](https://github.com/emircesur) | Adopting apps that were already installed, falling back gracefully when GitHub rate-limits, background update notifications |
| [GetPupster](https://github.com/mbirnbach/getpupster) | [@mbirnbach](https://github.com/mbirnbach) | Picking the right download for each OS and CPU, recognising Windows Installer and macOS installs, a native Rust/egui launcher |
| [PupsterHub](https://github.com/PupsterHubLauncher/PupsterHub) | [PupsterHubLauncher](https://github.com/PupsterHubLauncher) | Strict checks on where downloads come from, clear rate-limit messages, never replacing an app while it runs |
| [pupster-suite](https://github.com/erikerikerik/pupster-suite) | [@erikerikerik](https://github.com/erikerikerik) | ETag-cached release checks and installs that recover cleanly from interruptions |
| [Pupster Apps Launcher & Installer](https://github.com/ZifuM/Pupster-apps-launcher-installer) | [@ZifuM](https://github.com/ZifuM) | Release-page fallbacks and starting AppImage apps with a clean environment |
| [Pupster Launcher](https://github.com/EricVogt93/pupster-launcher) | [@EricVogt93](https://github.com/EricVogt93) | Desktop integration for AppImages and a careful self-update design |
| [LandingPupster](https://github.com/rallegretti/LandingPupster) | [@rallegretti](https://github.com/rallegretti) | Working with the Windows Installer directly and offering stable releases only |
| [Pupster Apps Manager](https://github.com/CryptoKey98/pupster-apps-manager) | [@CryptoKey98](https://github.com/CryptoKey98) | Scheduled background update checks and per-app launch options |
| [Pupster Launcher Launcher](https://github.com/tinyplayerss/pupster-hub-launcher) | [@tinyplayerss](https://github.com/tinyplayerss) | A friendly, one-window hub for the whole suite |
| [PupsterHub](https://github.com/MegaTheLEGEND/PupsterHub) | [@MegaTheLEGEND](https://github.com/MegaTheLEGEND) | Serving the apps' web builds from a self-hosted launcher |

## License and credits

Pupster Launcher is dual-licensed under [MIT](LICENSE-MIT) or [Apache-2.0](LICENSE-APACHE), at your option.
Copyright (c) 2026 Pupster Team and the Pupster Launcher contributors. Required notices are in [NOTICE](NOTICE).

Bundled fonts, icons, images and other assets keep their own open licenses; each one is listed
with its author, source and license in [ATTRIBUTION.md](ATTRIBUTION.md).

The app icons of the Pupster apps (`assets/app-icons/`) are each app's own icon, copied unmodified
from its repository and licensed like that app (MIT OR Apache-2.0).

**The Pupster name, logo and "A" mark are not licensed under MIT or Apache-2.0.** They (everything
in [`docs/brand/`](docs/brand/), plus the app icon in [`assets/app-icon/`](assets/app-icon/), the
logo in the launcher's header and the "A" tray icon)
are trademarks of the Pupster Team and are not covered by this license. They may be used only unmodified, and only as
part of this repository and Pupster Launcher, under [`docs/brand/LICENSE-brand.txt`](docs/brand/LICENSE-brand.txt).
Forks and modified versions must remove them.

<sub>Adobe, Photoshop, Illustrator, Premiere Pro, Lightroom, Acrobat, After Effects and InDesign are either registered trademarks or trademarks of Adobe in the United States and/or other countries. Microsoft, Word, PowerPoint and Excel are trademarks of the Microsoft group of companies. Autodesk and AutoCAD are registered trademarks or trademarks of Autodesk, Inc. Avid and Pro Tools are trademarks or registered trademarks of Avid Technology, Inc. All other trademarks are the property of their respective owners. These names are used only to describe what each Pupster App is for; the Pupster Suite is independent and is not affiliated with, sponsored by or endorsed by any of these companies.</sub>

<p align="center">
  <a href="https://www.pupster.co.nz/"><img alt="Pupster" src="docs/brand/pupster-mark.svg" width="28"></a><br>
  <sub>Made by the <a href="https://www.pupster.co.nz/">Pupster</a> team and community.</sub>
</p>
