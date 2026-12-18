# Pupster distribution notice

This is an independently branded Pupster distribution of Pupster Vector. The original application was developed by its upstream contributors, not written from scratch by Pupster. Original authorship, copyright, licence texts, document engines and source links are retained. See PUPSTER-CHANGES.md and the root START-HERE.md for this distribution.

<p align="center">
  <a href="https://www.pupster.co.nz/">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="docs/brand/pupster-logo-white.svg">
      <img alt="Pupster" src="docs/brand/pupster-logo.svg" width="200">
    </picture>
  </a>
</p>


<h1 align="center">Pupster Vector</h1>

<p align="center">
  <b>Vector illustration; an open-source, clean-room reimplementation of Adobe Illustrator, rebuilt in pure Rust.</b>
</p>

<p align="center">
  A fast, open-source, clean-room take on the Adobe Illustrator workflow. It runs natively on
  macOS, Windows, Linux and FreeBSD, and in the browser via WebAssembly. Built by the Pupster team.
</p>

<p align="center">
  <img alt="Status: in active development" src="https://img.shields.io/badge/status-in%20active%20development-e8573f">
  <img alt="Written in pure Rust" src="https://img.shields.io/badge/pure-Rust-b83a24?logo=rust&logoColor=white">
  <img alt="Runs on macOS, Windows, Linux, FreeBSD and the web" src="https://img.shields.io/badge/runs%20on-macOS%20%C2%B7%20Windows%20%C2%B7%20Linux%20%C2%B7%20FreeBSD%20%C2%B7%20Web-555555">
  <img alt="MCP server for agents" src="https://img.shields.io/badge/agents-MCP%20server-555555">
  <img alt="License: MIT OR Apache-2.0" src="https://img.shields.io/badge/license-MIT%20OR%20Apache--2.0-555555">
</p>

<p align="center">
  <a href="https://www.pupster.co.nz/contact"><img alt="Contact Pupster" src="https://img.shields.io/badge/Join%20us%20on%20Support-5865F2?style=for-the-badge&logo=discord&logoColor=white" height="40"></a>
</p>

<p align="center">
  <a href="https://www.pupster.co.nz/"><b>Pupster Vector on pupster.co.nz</b></a> ·
  <a href="https://www.pupster.co.nz/">Pupster</a> ·
  <a href="https://www.pupster.co.nz/">All Pupster Suite</a>
</p>

<br>

<p align="center">
  <img src="docs/images/shot-1-neon.png" alt="Pupster Vector editing the Neon Drive poster: the title is selected, the Appearance panel shows the settings of its live Outer Glow, and the Properties panel shows its character settings" width="100%">
  <br><sub><b>Neon Drive</b>: a Pathfinder-cut sun, live Outer Glow on the type and grid, and clipping masks · <code>examples/neon-drive.pupster-vector</code></sub>
</p>

> [!NOTE]
> **Pupster is a community of artists from all walks of life.** Digital, generative, music,
> games &mdash; if you make things, you're one of us. **[Come say hi on Support](https://www.pupster.co.nz/contact

<p align="center">
  <a href="#a-look-around">A look around</a> ·
  <a href="#made-in-pupster-vector">Made in Pupster Vector</a> ·
  <a href="#why-pupster-vector">Why Pupster Vector</a> ·
  <a href="#quick-start">Quick start</a> ·
  <a href="#status">Status</a> ·
  <a href="#downloads">Downloads</a> ·
  <a href="#the-pupstering-apps">The Pupster Suite</a> ·
  <a href="#license-and-credits">License</a>
</p>

## A look around

<table>
<tr>
<td width="50%" valign="top">
  <img src="docs/images/shot-2-ribbons.png" alt="Three live blend ribbons clipped to the artboard, one selected with its key paths showing; the Layers panel lists the clip group, the blends and the selected blend's two key paths" width="100%">
  <p align="center"><sub><b>Live Blends and Layers</b>: editable key paths, smooth colour, every object a row</sub></p>
</td>
<td width="50%" valign="top">
  <img src="docs/images/shot-4-bezier.png" alt="Direct Selection tool showing anchor points and Bézier handles on a crescent built with Pathfinder, with the contextual task bar below it" width="100%">
  <p align="center"><sub><b>Pen and Direct Selection</b>: real Bézier anchors and handles, plus a contextual task bar</sub></p>
</td>
</tr>
<tr>
<td width="50%" valign="top">
  <img src="docs/images/shot-5-perspective.png" alt="Two lit building facades drawn on the left and right planes of a two-point perspective grid at sunset, with the Perspective Selection tool and the Plane Switching Widget" width="100%">
  <p align="center"><sub><b>Perspective Grid</b>: art attached to its planes stays editable in perspective · <code>examples/perspective-city.pupster-vector</code></sub></p>
</td>
<td width="50%" valign="top">
  <img src="docs/images/shot-3-sheet.png" alt="Four artboards in the light UI theme: Pathfinder, Gradient Mesh, radial Repeat and Envelope Distort" width="100%">
  <p align="center"><sub><b>Multiple artboards, light theme</b>: Pathfinder · Gradient Mesh · live radial Repeat · Envelope Distort · <code>examples/feature-sheet.pupster-vector</code></sub></p>
</td>
</tr>
</table>

## Made in Pupster Vector

Every piece below was built entirely through Pupster Vector's command API, the same one the MCP server
exposes to agents, and exported by Pupster Vector's own renderer. The source files are in
[`examples/`](examples).

<table>
<tr>
<td width="50%" valign="top">
  <img src="docs/images/art-neon-drive.png" alt="Neon Drive synthwave poster: a striped orange sun setting between purple mountains over a glowing pink grid" width="100%">
  <p align="center"><sub><b>Neon Drive</b>: synthwave poster with glowing type and grid</sub></p>
</td>
<td width="50%" valign="top">
  <img src="docs/images/dusk-poster.png" alt="Dusk poster: a gradient sky with stars and birds, a glowing sun behind layered purple mountains and pine trees" width="100%">
  <p align="center"><sub><b>Dusk</b>: gradient sky, glowing sun, layered mountains</sub></p>
</td>
</tr>
<tr>
<td colspan="2" valign="top">
  <img src="docs/images/art-ribbons.png" alt="Live Blends: three wide ribbons blending yellow to pink and teal to purple, crossing over a dark background" width="100%">
  <p align="center"><sub><b>Live Blends</b>: 70 steps, smooth colour, editable spines</sub></p>
</td>
</tr>
<tr>
<td width="50%" valign="top">
  <img src="docs/images/art-repeat.png" alt="Radial Repeat mandala: teal petals around a coral center, ringed by yellow dots" width="100%">
  <p align="center"><sub><b>Radial Repeat</b>: a live mandala</sub></p>
</td>
<td width="50%" valign="top">
  <img src="docs/images/art-envelope.png" alt="Envelope Distort: rainbow stripes and the word WARP bent into a waving flag" width="100%">
  <p align="center"><sub><b>Envelope Distort</b>: striped type warped into a flag</sub></p>
</td>
</tr>
<tr>
<td width="50%" valign="top">
  <img src="docs/images/art-mesh.png" alt="Gradient Mesh: three softly shaded purple, pink and cyan spheres on a dark background" width="100%">
  <p align="center"><sub><b>Gradient Mesh</b>: shaded spheres</sub></p>
</td>
<td width="50%" valign="top">
  <img src="docs/images/art-pathfinder.png" alt="Pathfinder: a purple gradient crescent moon and three orange stars on a peach background" width="100%">
  <p align="center"><sub><b>Pathfinder</b>: a crescent and stars from exact booleans</sub></p>
</td>
</tr>
</table>

## Why Pupster Vector

- **Familiar.** Illustrator's layout, tools, menus, panels and shortcuts: the Pen, Direct Selection,
  Pathfinder, Smart Guides, Appearance, Swatches, Layers and more. You already know how to use it.
- **Fast.** Multithreaded SIMD rendering off the UI thread. 20,000 shapes render in about 27 ms at
  full retina resolution while the interface stays at 120 fps.
- **Robust.** Exact curve booleans (no "cannot perform operation"), unlimited undo via structural
  sharing, and property-tested file round trips.
- **Open.** A documented native format (`.pupster-vector`, JSON), first-class SVG, PDF (and
  PDF-compatible `.ai`) import and export, PNG/JPEG/WebP export, Export for Screens, and SVGZ,
  templates, GIF, TIFF and BMP on open.
- **Agent-native.** Every menu item, tool gesture, panel and dialog can be driven over a JSON
  control channel and an **MCP server**, so Claude and other agents can draw, edit and export the
  way a person does.
- **Everywhere.** One codebase for the desktop apps and the same UI in the browser.

## Quick start

```sh
cargo run --release -p pupster-vector                          # desktop app
cargo run --release -p pupster-vector -- examples/dusk-poster.pupster-vector
cargo run --release -p pupster-vector -- --control 7979        # + JSON control channel
cargo run --release -p pupster-vector-cli -- mcp               # MCP server (stdio)
cargo run --release -p pupster-vector-cli -- run --in examples/ribbons.pupster-vector --export out.pdf   # headless batch
cargo run --release -p pupster-vector-cli -- bench examples/neon-drive.pupster-vector                   # render timing
cargo xtask bundle                                        # dist/Pupster Vector.app (macOS)
cd apps/pupster-vector-web && trunk build --release            # web build → dist/web
cargo xtask ci                                            # fmt, clippy, tests, layering, wasm, vendor names
```

Japanese fonts come from [pupster-nz/pupster-fonts](https://pupster.co.nz), an optional
build input (releases always use it): `PUPSTER_FONTS_DIR="$PWD/../pupster-fonts" cargo run --release -p pupster-vector` (an absolute path).
Without it, Japanese text uses the installed system fonts. See [`docs/development.md`](docs/development.md#fonts-pupster-fonts-optional-build-input).

On machines with two graphics processors, Pupster Vector renders on the power-saving (integrated) one by default on
Windows and macOS, and on the one the desktop runs on under Linux. To choose, use **Preferences › Performance ›
Graphics Processor** and restart. If a graphics processor can't show the window, Pupster Vector starts again on the
next one. To pick one when starting the app, set `WGPU_POWER_PREF=high` (or `low`), or `WGPU_ADAPTER_NAME` to part of
its name, such as `WGPU_ADAPTER_NAME=nvidia` (see [`docs/development.md`](docs/development.md#desktop-graphics-processor)).

On native Wayland, winit 0.30 does not deliver dropped files. To open an SVG, use File › Open;
to place artwork in the current document, copy and paste the file in a file manager. For file
drag-and-drop, set **Preferences › Performance › Linux Display Server** to **X11 (XWayland)** and restart, or start
the app with `WAYLAND_DISPLAY= pupster-vector`: the window then opens through XWayland, where drops work
(see [`docs/development.md`](docs/development.md#linux-wayland-and-x11)).

On Linux under KDE Plasma 6.3 or later with Wayland, a drawing tablet's pen moves the cursor but Pupster Vector doesn't
respond to it yet (#491). Open the window through XWayland instead, with the same preference or `WAYLAND_DISPLAY= pupster-vector` (see
[`docs/development.md`](docs/development.md#linux-wayland-and-x11)).

### Use it from Claude Code and other agents

Register the MCP server with Claude Code:

```sh
claude mcp add pupster-vector -- /path/to/pupster-vector-cli mcp
```

To keep an agent to one project's files, give it folders to read and write (the same flags as Pupster Photo):

```sh
claude mcp add pupster-vector -- /path/to/pupster-vector-cli mcp --automation-read-root /work/project --automation-write-root /work/project
```

The details are in [`docs/mcp.md`](docs/mcp.md) and [`docs/control-protocol.md`](docs/control-protocol.md).

For the experimental, unsupported 64-bit Windows 7 build, see [Windows 7 instructions](docs/windows7.md).

## Status

Pupster Vector is under active development. [**ROADMAP.md**](ROADMAP.md) has the stage, the numbers by dimension
and what's next; [`docs/target-app-parity.md`](docs/target-app-parity.md) the full parity assessment and
[`docs/gaps.md`](docs/gaps.md) the ranked list of what's missing.

**Where we are (2026-10-10): alpha.** About 88% of Illustrator 2026's menu items, tools, effects and formats exist
(92.5% of menu items do something), feature depth is ~75%, and we estimate ~65% "ready for real work" for a mainstream illustrator (~62% against
all of Illustrator): everyday
vector illustration is close to usable: drawing and path tools,
Pathfinder and Shape Builder, paint, gradients, appearance and transparency, type with styles, threading and Hebrew/Arabic bidirectional layout, and
files (SVG, PDF and PDF-compatible `.ai` with PDF/X, EPS, DXF, EMF/WMF, raster formats, PSD out and PSD/PSB in as their merged image, Print, Package).
Affinity documents (`.af` from Affinity 3, `.afdesign`, `.afpub` and, by their content, `.afphoto` from Affinity 1 and 2) open
and place natively: layers, groups, artboards and pages, curves and shapes, fills, gradients and strokes, clipping
and masks, text and images, with what didn't come in (effects, adjustments, brushes, master pages…) listed in the
import warning; a file whose native data can't be read opens as its embedded preview, saying why. Pupster Vector
doesn't write Affinity files. Current `.af` validation includes 33 pinned files, native save/reload
and every-board SVG/PDF/PSD export, with fixes for Affinity 3 artboards, source-backed JPEGs and text runs.
[Scope and limits](crates/affinity/README.md); [source audit and remaining gaps](docs/affinity-validation.md).
The interface
speaks English, German, Japanese, Korean, Traditional and Simplified Chinese, Spanish, French, Hungarian, Italian, Russian and Ukrainian (and Czech and Brazilian Portuguese in the menus);
[localization-parity.md](docs/localization-parity.md) has the details.
The scores are self-assessed from our code against Illustrator's public documentation;
[target-app-parity.md](docs/target-app-parity.md#how-this-was-measured-2026-10-10) explains how far to trust them.

**What's missing:**
- reliable exchange of Illustrator's own `.ai` files (layer structure in real files; Illustrator's editing data isn't written);
- an interaction-fidelity pass covering every tool's modifiers and small behaviours;
- 3D and Materials beyond the initial live Revolve (Extrude & Bevel, Inflate, Rotate, materials);
- about half of the Photoshop-style raster effects (28 of 57 still missing; Film Grain is available under Artistic) and the Effect Gallery;
- CJK composition for vertical type (vertical type itself has initial support, with a Japanese interface);
- scripting, and the rest of Variables (image and graph kinds, dataset import);
- generative AI features.

**Where we're going:** next is the interaction-fidelity pass, `.ai` files from real users and start-up stability,
alongside the raster-effects package; then type, the Illustrator 2026 additions and 3D. The ranked list is in
[`docs/gaps.md`](docs/gaps.md).

**Workspace:** `crates/{geom, color, doc, pathops, text, effects, three-d, trace, brush, render, svg, pdf, eps, cad, metafile, format, tools, engine, ui-egui, mcp, testkit}`
and `apps/{pupster-vector, pupster-vector-cli, pupster-vector-web}`. The egui frontend is its own crate, so
the UI can be swapped without touching the engine.

Agent and contributor rules (clean-room, the asset policy, no panics in shipped code, quality gates) are in
[`AGENTS.md`](AGENTS.md); [`docs/development.md`](docs/development.md#robustness-pupster-vector-never-crashes)
explains how Pupster Vector avoids crashing, and [`docs/releasing.md`](docs/releasing.md) how releases are built,
signed and published. Every bundled asset is listed with its licence in [`ASSETS.md`](ASSETS.md).

## Downloads

**New to Pupster Vector?** Download it from the [Pupster Vector page on pupster.co.nz](https://www.pupster.co.nz/ That's the easiest way to install it.

**Want a specific build or format?** On GitHub, the [latest release](https://pupster.co.nz) has every build listed below, and [all releases](https://pupster.co.nz) has earlier versions and their notes. `<ver>` in the file names is the version number, and `SHA256SUMS.txt` lists a checksum for every file.

### Windows

| Build | Installer | Portable |
|---|---|---|
| x64 (64-bit Intel/AMD) | `pupster-vector-<ver>-windows-x64.msi` | `pupster-vector-<ver>-windows-x64-portable.zip` |
| arm64 (Snapdragon and other ARM PCs) | `pupster-vector-<ver>-windows-arm64.msi` | `pupster-vector-<ver>-windows-arm64-portable.zip` |
| x86 (32-bit) | `pupster-vector-<ver>-windows-x86.msi` | `pupster-vector-<ver>-windows-x86-portable.zip` |

Installers and executables are code-signed.

### macOS

| Build | File | Notes |
|---|---|---|
| App, universal (Apple silicon + Intel) | `pupster-vector-<ver>-macos-universal.dmg` | Signed and notarized |
| Command-line tool, universal | `pupster-vector-cli-<ver>-macos-universal.zip` | Signed and notarized |

### Linux

| Format | x86_64 | aarch64 (ARM64) | Notes |
|---|---|---|---|
| AppImage | `pupster-vector-<ver>-linux-x86_64.AppImage` | `pupster-vector-<ver>-linux-aarch64.AppImage` | Runs anywhere; updates itself with [AppImageUpdate](https://github.com/AppImageCommunity/AppImageUpdate) (`.zsync` files) |
| Flatpak | `pupster-vector-<ver>-linux-x86_64.flatpak` | `pupster-vector-<ver>-linux-aarch64.flatpak` | Sandboxed; `flatpak install --user <file>` |
| Debian/Ubuntu | `pupster-vector-<ver>-linux-x86_64.deb` | `pupster-vector-<ver>-linux-aarch64.deb` | |
| Fedora/RHEL/openSUSE | `pupster-vector-<ver>-linux-x86_64.rpm` | `pupster-vector-<ver>-linux-aarch64.rpm` | |
| Tarball | `pupster-vector-<ver>-linux-x86_64.tar.gz` | `pupster-vector-<ver>-linux-aarch64.tar.gz` | Unpack anywhere |

### FreeBSD

| Build | File |
|---|---|
| x86_64 | `pupster-vector-<ver>-freebsd-x86_64.tar.gz` |

### Web (WebAssembly)

| Build | File | Notes |
|---|---|---|
| Static site | `pupster-vector-web-<ver>.zip` | Runs in a modern browser; host it on any static server |

## The Pupster Suite

Pupster Vector is one of the **Pupster Suite**: free, open-source creative tools from the
[Pupster](https://www.pupster.co.nz/ team, each written from scratch in Rust and each able to
stand on its own.

| | App | What it's for | Code | Learn more |
|:-:|---|---|---|---|
| <img src="https://raw.githubusercontent.com/pupster-nz/pupster-photo/main/assets/app-icon/hicolor/64x64/apps/co.nz.pupster.photo.png" alt="" width="32" height="32"> | **Pupster Photo** | Image editing: layers, masks, type and real PSD files | [GitHub](https://pupster.co.nz) | [Website](https://www.pupster.co.nz/ |
| <img src="https://raw.githubusercontent.com/pupster-nz/pupster-vector/main/assets/app-icon/hicolor/64x64/apps/co.nz.pupster.vector.png" alt="" width="32" height="32"> | **Pupster Vector** | **Vector illustration · you are here** | [GitHub](https://pupster.co.nz) | [Website](https://www.pupster.co.nz/ |
| <img src="https://raw.githubusercontent.com/pupster-nz/pupster-film/main/assets/app-icon/hicolor/64x64/apps/co.nz.pupster.film.png" alt="" width="32" height="32"> | **Pupster Film** | Video editing, color and sound | [GitHub](https://pupster.co.nz) | [Website](https://www.pupster.co.nz/ |
| <img src="https://raw.githubusercontent.com/pupster-nz/pupster-light/main/assets/app-icon/hicolor/64x64/apps/co.nz.pupster.light.png" alt="" width="32" height="32"> | **Pupster Light** | Photo library and raw development | [GitHub](https://pupster.co.nz) | [Website](https://www.pupster.co.nz/ |
| <img src="https://raw.githubusercontent.com/pupster-nz/pupster-pdf/main/assets/app-icon/hicolor/64x64/apps/co.nz.pupster.pdf.png" alt="" width="32" height="32"> | **Pupster PDF** | Reading, organizing and protecting PDFs | [GitHub](https://pupster.co.nz) | [Website](https://www.pupster.co.nz/ |
| <img src="https://raw.githubusercontent.com/pupster-nz/pupster-effects/main/assets/app-icon/hicolor/64x64/apps/co.nz.pupster.effects.png" alt="" width="32" height="32"> | **Pupster Effects** | Motion graphics and visual effects | [GitHub](https://pupster.co.nz) | [Website](https://www.pupster.co.nz/ |
| <img src="https://raw.githubusercontent.com/pupster-nz/pupster-design/main/assets/app-icon/hicolor/64x64/apps/co.nz.pupster.design.png" alt="" width="32" height="32"> | **Pupster Design** | Page layout and publishing | [GitHub](https://pupster.co.nz) | [Website](https://www.pupster.co.nz/ |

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
  <a href="https://www.pupster.co.nz/">Pupster Vector</a>
</p>

## Star history

[![Star History Chart](https://api.star-history.com/svg?repos=pupster-nz/pupster-vector&type=Date&legend=top-left)](https://www.star-history.com/?repos=pupster-nz%2Fpupster-vector&type=date&legend=top-left)

## License and credits

Pupster Vector is dual-licensed under [MIT](LICENSE-MIT) or [Apache-2.0](LICENSE-APACHE), at your option.
Copyright (c) 2026 Pupster Team and the Pupster Vector contributors. Required notices are in [NOTICE](NOTICE).

Bundled fonts, icons, images and other assets keep their own open licenses; each one is listed
with its author, source and license in [ASSETS.md](ASSETS.md). Release builds also embed the
fonts of [pupster-fonts](https://pupster.co.nz) (Japanese,
Simplified Chinese and Arabic faces; SIL Open Font License 1.1).

The app icon (an engraved dragon on Pupster Vector red, `#e8573f`) is the owner's original artwork; its
palette and files are in [`assets/app-icon/`](assets/app-icon/README.md).

The Pupster name, wordmark and logos in [`docs/brand/`](docs/brand/) are trademarks of the
Pupster Team and are not covered by this license. They may be used only unmodified, and only as
part of this repository and Pupster Vector, under [`docs/brand/LICENSE-brand.txt`](docs/brand/LICENSE-brand.txt).
Forks and modified versions must remove them.

<sub>Adobe, Photoshop, Illustrator, Premiere Pro, Lightroom, Acrobat, After Effects and InDesign are trademarks or registered trademarks of Adobe Inc. in the United States and/or other countries. Pupster Vector is an independent, open-source project and is not affiliated with, sponsored by or endorsed by Adobe Inc.; these names are used only to describe the workflows it is compatible with.</sub>

<p align="center">
  <a href="https://www.pupster.co.nz/"><img alt="Pupster" src="docs/brand/pupster-mark.svg" width="28"></a><br>
  <sub>Made by the <a href="https://www.pupster.co.nz/">Pupster</a> team and community.</sub>
</p>
