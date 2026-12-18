# Pupster Suite

![Pupster Icon Palette](PUPSTER-ICON-PALETTE.png)

**Pupster Suite** is a free, ad-free, 100% open-source collection of **23 desktop applications** for **Windows, macOS, and Linux**, built and maintained in New Zealand by **Pupster (Te Manga Tuia Ltd)**.

- **Official free downloads (Windows, macOS & Linux):** [https://pupster.co.nz/software](https://pupster.co.nz/software)
- **License:** [GNU General Public License v3.0 (GPL-3.0)](LICENSE)
- **No adverts, no subscriptions, no paywalls, no tracking.**

Anyone is welcome to use, inspect, learn from, modify, and share improvements to Pupster Suite under the terms of the GNU GPL-3.0 license.

## Included Applications (23)

| Category | Applications |
| --- | --- |
| **Suite Hub** | Pupster Launcher |
| **Office & PDF** | Pupster Writer, Pupster Sheets, Pupster Slides, Pupster PDF, Pupster OCR |
| **Creative & Design** | Pupster Photo, Pupster Light, Pupster Vector, Pupster Design, Pupster Paint, Pupster CAD |
| **Video & Audio** | Pupster Film, Pupster Effects, Pupster Sound, Pupster Stream, Pupster Video |
| **Business & AI** | Pupster HQ, Pupster POS, Pupster Assistant (Sprocket) |
| **Utilities** | Pupster File Organiser, Pupster Recovery, Pupster Calculator |

## Building from Source

### Prerequisites
- **Python** 3.8+
- **Rust** `1.95.0` (via [rustup](https://rustup.rs/))
- **CMake** and **Git**
- Native C/C++ toolchain:
  - **Windows:** Visual Studio Build Tools (Desktop development with C++ workload & Windows SDK)
  - **macOS:** Xcode Command Line Tools (`xcode-select --install`)
  - **Linux:** `build-essential`, `pkg-config`, and standard desktop graphics/audio development libraries

### Build a single native app
```bash
python3 build.py --only pupster-launcher
```

### Build on Windows (Developer PowerShell for Visual Studio)
```powershell
.\Build-Pupster-Windows.ps1
```

### Build on macOS
```bash
./Build-Pupster-Mac.command
```

## Contributing

Pull requests, bug reports, translations, and improvements are welcome! See [CONTRIBUTING.md](CONTRIBUTING.md) for guidelines.

## Code Signing Policy

Free code signing on Windows is provided by [SignPath.io](https://about.signpath.io/), certificate by [SignPath Foundation](https://signpath.org/).

- **Build & signing workflow:** Official Windows release binaries are compiled automatically from this public repository via GitHub Actions (`.github/workflows/windows-release.yml`) and submitted to SignPath for code signing. Local developer builds are never signed with release certificates.
- **Team roles:**
  - **Committers & Reviewers:** Pupster Suite maintainers (`Te Manga Tuia Ltd` / `@Pupstertech`).
  - **Approvers:** Project owner (`Judah Atkinson`, `@Pupstertech`, `manager@pupster.co.nz`) reviews and approves release signing requests.
- **Privacy Policy:** Pupster Suite desktop applications run locally offline and do not transmit personal user files, telemetry, or analytics to Pupster servers unless a user explicitly checks for launcher updates (which requests only a static release manifest over HTTPS verified with SHA-256). See [https://pupster.co.nz/privacy](https://pupster.co.nz/privacy).

## License & Third-Party Attribution

Pupster Suite is licensed under the **GNU General Public License v3.0** (see [LICENSE](LICENSE)).

Individual upstream components retain their original MIT and Apache-2.0 copyright and license notices inside each application directory under `sources/` and in the `Licences/` folder, in full compliance with their terms.
