# Asset attribution

Every non-code asset in this repository (icons, images, fonts, example art, colour profiles, presets) is listed here with its author, source and licence. `cargo xtask assets` (part of `cargo xtask ci`) fails if an asset file is missing from this table.

**Policy (mandatory):** Pupster Vector contains **no Adobe iconography, images, artwork, presets, swatch/brush/symbol/pattern libraries or ICC profiles**. Every asset is either original work by Pupster Vector contributors, or third-party material under an open licence (OSI open source, public domain / CC0, or Creative Commons that allows redistribution), and it is attributed below. Screenshots of Adobe software are never committed. The one exception is the Pupster name, wordmark and logos in `docs/brand/`: Pupster trademarks, not open source, usable only under [`docs/brand/LICENSE-brand.txt`](docs/brand/LICENSE-brand.txt).

Generated-in-code art is original and has no file to list. This covers the default swatches, brushes, symbols, patterns, graphic styles, image-trace presets and the vector tool cursors (`crates/ui-egui/src/cursors.rs`).

**Font files are never committed here.** Fonts shared by the Pupstering Apps live in [pupster-nz/pupster-fonts](https://pupster.co.nz) (rules: pupsterrules [`standards/fonts.md`](https://github.com/pupster-nz/pupsterrules/blob/main/standards/fonts.md)). The small Latin UI/document fonts below predate that rule and stay.

**Optional build input: pupster-fonts.** Builds made with `PUPSTER_FONTS_DIR=<pupster-fonts checkout>` (all official releases) embed the Japanese fonts listed in its [`ATTRIBUTION.md`](https://pupster.co.nz): BIZ UDPGothic Regular and Bold, Shippori Mincho Regular and BIZ UDMincho Regular (web builds: BIZ UDPGothic Regular only), all under the SIL Open Font License 1.1. They are not files in this repository; release packages carry each one's `OFL-<family>.txt`. Builds without `PUPSTER_FONTS_DIR` embed none of them.

| Asset | Author | Source | Licence | Notes |
|---|---|---|---|---|
| `docs/brand/pupster-logo-white.png` | Pupster team (project owner) | https://pupster.co.nz/ | Pupster trademark, see docs/brand/LICENSE-brand.txt (not open source) | Used in README only; not shipped in the app |
| `docs/brand/pupster-logo-white.svg` | Pupster team (project owner) | https://pupster.co.nz/ | Pupster trademark, see docs/brand/LICENSE-brand.txt (not open source) | Used in README only; not shipped in the app |
| `docs/brand/pupster-logo.png` | Pupster team (project owner) | https://pupster.co.nz/ | Pupster trademark, see docs/brand/LICENSE-brand.txt (not open source) | Used in README only; not shipped in the app |
| `docs/brand/pupster-logo.svg` | Pupster team (project owner) | https://pupster.co.nz/ | Pupster trademark, see docs/brand/LICENSE-brand.txt (not open source) | Used in README only; not shipped in the app |
| `docs/brand/pupster-mark-black.png` | Pupster team (project owner) | https://pupster.co.nz/ | Pupster trademark, see docs/brand/LICENSE-brand.txt (not open source) | Used in README only; not shipped in the app |
| `docs/brand/pupster-mark-black.svg` | Pupster team (project owner) | https://pupster.co.nz/ | Pupster trademark, see docs/brand/LICENSE-brand.txt (not open source) | Used in README only; not shipped in the app |
| `docs/brand/pupster-mark.png` | Pupster team (project owner) | https://pupster.co.nz/ | Pupster trademark, see docs/brand/LICENSE-brand.txt (not open source) | Used in README only; not shipped in the app |
| `docs/brand/pupster-mark.svg` | Pupster team (project owner) | https://pupster.co.nz/ | Pupster trademark, see docs/brand/LICENSE-brand.txt (not open source) | Used in README only; not shipped in the app |
| `assets/app-icon/LICENSE.txt` | (licence/readme text) | Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/app-icon/README.md` | (licence/readme text) | Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/app-icon/hicolor/128x128/apps/co.nz.pupster.vector.png` | Project owner (Pupster team) | Original artwork drawn in Pupster for Pupster Vector, vectorised and rendered by `packaging/icons.sh` | MIT OR Apache-2.0 (`assets/app-icon/LICENSE.txt`) | App icon (engraved dragon) |
| `assets/app-icon/hicolor/16x16/apps/co.nz.pupster.vector.png` | Project owner (Pupster team) | Original artwork drawn in Pupster for Pupster Vector, vectorised and rendered by `packaging/icons.sh` | MIT OR Apache-2.0 (`assets/app-icon/LICENSE.txt`) | App icon (engraved dragon) |
| `assets/app-icon/hicolor/24x24/apps/co.nz.pupster.vector.png` | Project owner (Pupster team) | Original artwork drawn in Pupster for Pupster Vector, vectorised and rendered by `packaging/icons.sh` | MIT OR Apache-2.0 (`assets/app-icon/LICENSE.txt`) | App icon (engraved dragon) |
| `assets/app-icon/hicolor/256x256/apps/co.nz.pupster.vector.png` | Project owner (Pupster team) | Original artwork drawn in Pupster for Pupster Vector, vectorised and rendered by `packaging/icons.sh` | MIT OR Apache-2.0 (`assets/app-icon/LICENSE.txt`) | App icon (engraved dragon) |
| `assets/app-icon/hicolor/32x32/apps/co.nz.pupster.vector.png` | Project owner (Pupster team) | Original artwork drawn in Pupster for Pupster Vector, vectorised and rendered by `packaging/icons.sh` | MIT OR Apache-2.0 (`assets/app-icon/LICENSE.txt`) | App icon (engraved dragon) |
| `assets/app-icon/hicolor/48x48/apps/co.nz.pupster.vector.png` | Project owner (Pupster team) | Original artwork drawn in Pupster for Pupster Vector, vectorised and rendered by `packaging/icons.sh` | MIT OR Apache-2.0 (`assets/app-icon/LICENSE.txt`) | App icon (engraved dragon) |
| `assets/app-icon/hicolor/512x512/apps/co.nz.pupster.vector.png` | Project owner (Pupster team) | Original artwork drawn in Pupster for Pupster Vector, vectorised and rendered by `packaging/icons.sh` | MIT OR Apache-2.0 (`assets/app-icon/LICENSE.txt`) | App icon (engraved dragon) |
| `assets/app-icon/hicolor/64x64/apps/co.nz.pupster.vector.png` | Project owner (Pupster team) | Original artwork drawn in Pupster for Pupster Vector, vectorised and rendered by `packaging/icons.sh` | MIT OR Apache-2.0 (`assets/app-icon/LICENSE.txt`) | App icon (engraved dragon) |
| `assets/app-icon/hicolor/scalable/apps/co.nz.pupster.vector.svg` | Project owner (Pupster team) | Original artwork drawn in Pupster for Pupster Vector, vectorised and rendered by `packaging/icons.sh` | MIT OR Apache-2.0 (`assets/app-icon/LICENSE.txt`) | App icon (engraved dragon) |
| `assets/app-icon/pupster-vector-1024.png` | Project owner (Pupster team) | Original artwork drawn in Pupster for Pupster Vector, vectorised and rendered by `packaging/icons.sh` | MIT OR Apache-2.0 (`assets/app-icon/LICENSE.txt`) | App icon (engraved dragon) |
| `assets/app-icon/pupster-vector-macos-512.png` | Project owner (Pupster team) | Original artwork drawn in Pupster for Pupster Vector, vectorised and rendered by `packaging/icons.sh` | MIT OR Apache-2.0 (`assets/app-icon/LICENSE.txt`) | App icon (engraved dragon) |
| `assets/app-icon/pupster-vector-small.svg` | Project owner (Pupster team) | Original artwork drawn in Pupster for Pupster Vector, vectorised and rendered by `packaging/icons.sh` | MIT OR Apache-2.0 (`assets/app-icon/LICENSE.txt`) | App icon (engraved dragon) |
| `assets/app-icon/pupster-vector.icns` | Project owner (Pupster team) | Original artwork drawn in Pupster for Pupster Vector, vectorised and rendered by `packaging/icons.sh` | MIT OR Apache-2.0 (`assets/app-icon/LICENSE.txt`) | App icon (engraved dragon) |
| `assets/app-icon/pupster-vector.ico` | Project owner (Pupster team) | Original artwork drawn in Pupster for Pupster Vector, vectorised and rendered by `packaging/icons.sh` | MIT OR Apache-2.0 (`assets/app-icon/LICENSE.txt`) | App icon (engraved dragon) |
| `assets/app-icon/pupster-vector.svg` | Project owner (Pupster team) | Original artwork drawn in Pupster for Pupster Vector, vectorised and rendered by `packaging/icons.sh` | MIT OR Apache-2.0 (`assets/app-icon/LICENSE.txt`) | App icon (engraved dragon) |
| `packaging/macos/dmg/background.svg` | Xus Badia (contributed in #493) | Original artwork for Pupster Vector's DMG window; links the app icon `assets/app-icon/pupster-vector-small.svg` | MIT OR Apache-2.0 (licensed by the contributor under the project licence) | DMG background source. Text in Inter and JetBrains Mono (OFL-1.1, `assets/fonts`), not embedded; paper grain generated by an SVG `feTurbulence` filter |
| `packaging/macos/dmg/background.tiff` | Xus Badia (contributed in #493) | Rendered from `packaging/macos/dmg/background.svg` by `packaging/macos/dmg/generate.py` | MIT OR Apache-2.0 | 1x + 2x DMG background; includes the app icon (see its rows), text rendered from OFL-1.1 fonts and LittleCMS's built-in sRGB profile ("No copyright, use freely") |
| `packaging/macos/dmg/DS_Store` | Xus Badia (layout, #493) | Written by `packaging/macos/dmg/generate.py` | MIT OR Apache-2.0 | Finder view settings for the DMG (window, icon size and positions, background alias); no machine data |
| `assets/fonts/Inter-Medium.ttf` | Rasmus Andersson / The Inter Project Authors | https://github.com/rsms/inter | OFL-1.1 (`assets/fonts/OFL-Inter.txt`) | Open-source typeface, not product iconography or artwork |
| `assets/fonts/Inter-Regular.ttf` | Rasmus Andersson / The Inter Project Authors | https://github.com/rsms/inter | OFL-1.1 (`assets/fonts/OFL-Inter.txt`) | Open-source typeface, not product iconography or artwork |
| `assets/fonts/Inter-SemiBold.ttf` | Rasmus Andersson / The Inter Project Authors | https://github.com/rsms/inter | OFL-1.1 (`assets/fonts/OFL-Inter.txt`) | Open-source typeface, not product iconography or artwork |
| `assets/fonts/JetBrainsMono-Regular.ttf` | The JetBrains Mono Project Authors | https://github.com/JetBrains/JetBrainsMono | OFL-1.1 (`assets/fonts/OFL-JetBrainsMono.txt`) | Open-source typeface, not product iconography or artwork |
| `assets/fonts/SourceSans3-Bold.ttf` | Paul D. Hunt / Adobe (released as open source) | https://github.com/adobe-fonts/source-sans | OFL-1.1 (`assets/fonts/OFL-SourceSans3.txt`) | Open-source typeface, not product iconography or artwork |
| `assets/fonts/SourceSans3-It.ttf` | Paul D. Hunt / Adobe (released as open source) | https://github.com/adobe-fonts/source-sans | OFL-1.1 (`assets/fonts/OFL-SourceSans3.txt`) | Open-source typeface, not product iconography or artwork |
| `assets/fonts/SourceSans3-Regular.ttf` | Paul D. Hunt / Adobe (released as open source) | https://github.com/adobe-fonts/source-sans | OFL-1.1 (`assets/fonts/OFL-SourceSans3.txt`) | Open-source typeface, not product iconography or artwork |
| `assets/fonts/SourceSans3-Semibold.ttf` | Paul D. Hunt / Adobe (released as open source) | https://github.com/adobe-fonts/source-sans | OFL-1.1 (`assets/fonts/OFL-SourceSans3.txt`) | Open-source typeface, not product iconography or artwork |
| `assets/fonts/SourceSerif4-Regular.ttf` | Frank Grießhammer / Adobe (released as open source) | https://github.com/adobe-fonts/source-serif | OFL-1.1 (`assets/fonts/OFL-SourceSerif4.txt`) | Open-source typeface, not product iconography or artwork |
| `assets/fonts/OFL-Inter.txt` | (licence text) | upstream project | — |  |
| `assets/fonts/OFL-JetBrainsMono.txt` | (licence text) | upstream project | — |  |
| `assets/fonts/OFL-SourceSans3.txt` | (licence text) | upstream project | — |  |
| `assets/fonts/OFL-SourceSerif4.txt` | (licence text) | upstream project | — |  |
| `assets/icons/LICENSE-lucide.txt` | (licence text) | upstream project | — |  |
| `assets/icons/align-center-horizontal.svg` | Lucide Icons and Contributors | https://lucide.dev (lucide-static v1.49.0; header kept in file) | ISC (`assets/icons/LICENSE-lucide.txt`) |  |
| `assets/icons/align-center-vertical.svg` | Lucide Icons and Contributors | https://lucide.dev (lucide-static v1.49.0; header kept in file) | ISC (`assets/icons/LICENSE-lucide.txt`) |  |
| `assets/icons/align-end-horizontal.svg` | Lucide Icons and Contributors | https://lucide.dev (lucide-static v1.49.0; header kept in file) | ISC (`assets/icons/LICENSE-lucide.txt`) |  |
| `assets/icons/align-end-vertical.svg` | Lucide Icons and Contributors | https://lucide.dev (lucide-static v1.49.0; header kept in file) | ISC (`assets/icons/LICENSE-lucide.txt`) |  |
| `assets/icons/align-horizontal-justify-center.svg` | Lucide Icons and Contributors | https://lucide.dev (lucide-static v1.49.0; header kept in file) | ISC (`assets/icons/LICENSE-lucide.txt`) |  |
| `assets/icons/align-horizontal-justify-end.svg` | Lucide Icons and Contributors | https://lucide.dev (lucide-static v1.49.0; header kept in file) | ISC (`assets/icons/LICENSE-lucide.txt`) |  |
| `assets/icons/align-horizontal-justify-start.svg` | Lucide Icons and Contributors | https://lucide.dev (lucide-static v1.49.0; header kept in file) | ISC (`assets/icons/LICENSE-lucide.txt`) |  |
| `assets/icons/align-start-horizontal.svg` | Lucide Icons and Contributors | https://lucide.dev (lucide-static v1.49.0; header kept in file) | ISC (`assets/icons/LICENSE-lucide.txt`) |  |
| `assets/icons/align-start-vertical.svg` | Lucide Icons and Contributors | https://lucide.dev (lucide-static v1.49.0; header kept in file) | ISC (`assets/icons/LICENSE-lucide.txt`) |  |
| `assets/icons/align-vertical-justify-center.svg` | Lucide Icons and Contributors | https://lucide.dev (lucide-static v1.49.0; header kept in file) | ISC (`assets/icons/LICENSE-lucide.txt`) |  |
| `assets/icons/align-vertical-justify-end.svg` | Lucide Icons and Contributors | https://lucide.dev (lucide-static v1.49.0; header kept in file) | ISC (`assets/icons/LICENSE-lucide.txt`) |  |
| `assets/icons/align-vertical-justify-start.svg` | Lucide Icons and Contributors | https://lucide.dev (lucide-static v1.49.0; header kept in file) | ISC (`assets/icons/LICENSE-lucide.txt`) |  |
| `assets/icons/arrow-left-right.svg` | Lucide Icons and Contributors | https://lucide.dev (lucide-static v1.49.0; header kept in file) | ISC (`assets/icons/LICENSE-lucide.txt`) |  |
| `assets/icons/arrow-up-down.svg` | Lucide Icons and Contributors | https://lucide.dev (lucide-static v1.49.0; header kept in file) | ISC (`assets/icons/LICENSE-lucide.txt`) |  |
| `assets/icons/blend.svg` | Lucide Icons and Contributors | https://lucide.dev (lucide-static v1.49.0; header kept in file) | ISC (`assets/icons/LICENSE-lucide.txt`) |  |
| `assets/icons/brush.svg` | Lucide Icons and Contributors | https://lucide.dev (lucide-static v1.49.0; header kept in file) | ISC (`assets/icons/LICENSE-lucide.txt`) |  |
| `assets/icons/chart-column.svg` | Lucide Icons and Contributors | https://lucide.dev (lucide-static v1.49.0; header kept in file) | ISC (`assets/icons/LICENSE-lucide.txt`) |  |
| `assets/icons/chevron-down.svg` | Lucide Icons and Contributors | https://lucide.dev (lucide-static v1.49.0; header kept in file) | ISC; derived from Feather, also MIT (`assets/icons/LICENSE-lucide.txt`) |  |
| `assets/icons/chevron-left.svg` | Lucide Icons and Contributors | https://lucide.dev (lucide-static v1.49.0; header kept in file) | ISC; derived from Feather, also MIT (`assets/icons/LICENSE-lucide.txt`) |  |
| `assets/icons/chevron-right.svg` | Lucide Icons and Contributors | https://lucide.dev (lucide-static v1.49.0; header kept in file) | ISC; derived from Feather, also MIT (`assets/icons/LICENSE-lucide.txt`) |  |
| `assets/icons/chevrons-left.svg` | Lucide Icons and Contributors | https://lucide.dev (lucide-static v1.49.0; header kept in file) | ISC; derived from Feather, also MIT (`assets/icons/LICENSE-lucide.txt`) |  |
| `assets/icons/chevrons-right.svg` | Lucide Icons and Contributors | https://lucide.dev (lucide-static v1.49.0; header kept in file) | ISC; derived from Feather, also MIT (`assets/icons/LICENSE-lucide.txt`) |  |
| `assets/icons/circle.svg` | Lucide Icons and Contributors | https://lucide.dev (lucide-static v1.49.0; header kept in file) | ISC; derived from Feather, also MIT (`assets/icons/LICENSE-lucide.txt`) |  |
| `assets/icons/clipboard-paste.svg` | Lucide Icons and Contributors | https://lucide.dev (lucide-static v1.49.0; header kept in file) | ISC (`assets/icons/LICENSE-lucide.txt`) |  |
| `assets/icons/cloud.svg` | Lucide Icons and Contributors | https://lucide.dev (lucide-static v1.49.0; header kept in file) | ISC (`assets/icons/LICENSE-lucide.txt`) |  |
| `assets/icons/combine.svg` | Lucide Icons and Contributors | https://lucide.dev (lucide-static v1.49.0; header kept in file) | ISC (`assets/icons/LICENSE-lucide.txt`) |  |
| `assets/icons/copy.svg` | Lucide Icons and Contributors | https://lucide.dev (lucide-static v1.49.0; header kept in file) | ISC (`assets/icons/LICENSE-lucide.txt`) |  |
| `assets/icons/dc-actions.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-al-bottom.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-al-center.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-al-hcenter.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-al-left.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-al-right.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-al-top.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-al-vcenter.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-align.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-alignto-artboard.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-alignto-key.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-alignto-selection.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-anchor.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-anchor-smooth.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-appearance.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-arc.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-arrow-down.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-arrow-extend.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-arrow-fill.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 | The Selection and Direct Selection arrows' fill, painted black or white under their outline |
| `assets/icons/dc-arrow-tip.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-arrow-up.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-artboard-options.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-artboards.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-blend.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-bloat.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-cap-butt.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-cap-round.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-cap-square.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-center-hide.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-center-show.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-clear.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-color-guide.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-crystallize.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-cube.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-dash-align.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-dash-exact.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-dir-off.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-dir-on.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-direct.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-dist-bottom.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-dist-hcenter.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-dist-hspace.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-dist-left.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-dist-right.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-dist-top.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-dist-vcenter.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-dist-vspace.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-draw-behind.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-draw-inside.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-draw-normal.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-ellipse.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-fill-none.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-flare.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-folder.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-free-transform.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-fx.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-gamut.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-grad-freeform.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-grad-linear.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-grad-radial.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-grad-stroke-across.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-grad-stroke-along.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-grad-stroke-within.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-gradient.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-graphic-styles.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-grid-view.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-group-select.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-join-bevel.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-join-miter.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-join-round.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-join.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-knife.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-line-cut.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-line.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-list-view.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-live-bucket.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-live-select.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-mask-none.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-measure.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-mesh.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-mirror-cut.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-new-fill.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-new-item.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-new-stroke.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-options.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-para-center.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-para-justify-all.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-para-justify-center.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-para-justify-left.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-para-justify-right.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-para-left.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-para-ltr.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-para-right.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-para-rtl.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-path-eraser.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-pathfinder.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-perspective.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-pf-crop.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-pf-divide.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-pf-exclude.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-pf-intersect.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-pf-merge.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-pf-minus-back.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-pf-minus-front.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-pf-outline.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-pf-trim.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-pf-unite.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-place-symbol.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-polar-grid.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-polygon.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-pucker.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-puppet.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-rearrange.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-rect-cut.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-rect-grid.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-reference-point.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-remove-brush.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-reshape.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-reverse.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-rotate-view.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-rounded-rect.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-rule-evenodd.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-rule-nonzero.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-scallop.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-screen-mode.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-selection.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-shape-builder.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-shear.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-smooth.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-stroke-center.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-stroke-inside.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-stroke-outside.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-stroke.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-swap.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-swatch-kinds.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-symbol-sprayer.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-touch-type.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-transform-panel.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-transparency.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-twirl.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-type-area.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-type-path.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-type-vertical.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-width-profile.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-width.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-wrinkle.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-zoom-large.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/dc-zoom-small.svg` | Pupster Vector contributors | Original work, drawn for Pupster Vector | MIT OR Apache-2.0 |  |
| `assets/icons/ellipsis.svg` | Lucide Icons and Contributors | https://lucide.dev (lucide-static v1.49.0; header kept in file) | ISC (`assets/icons/LICENSE-lucide.txt`) |  |
| `assets/icons/eraser.svg` | Lucide Icons and Contributors | https://lucide.dev (lucide-static v1.49.0; header kept in file) | ISC (`assets/icons/LICENSE-lucide.txt`) |  |
| `assets/icons/eye-off.svg` | Lucide Icons and Contributors | https://lucide.dev (lucide-static v1.49.0; header kept in file) | ISC (`assets/icons/LICENSE-lucide.txt`) |  |
| `assets/icons/eye.svg` | Lucide Icons and Contributors | https://lucide.dev (lucide-static v1.49.0; header kept in file) | ISC (`assets/icons/LICENSE-lucide.txt`) |  |
| `assets/icons/file-plus.svg` | Lucide Icons and Contributors | https://lucide.dev (lucide-static v1.49.0; header kept in file) | ISC (`assets/icons/LICENSE-lucide.txt`) |  |
| `assets/icons/flip-horizontal-2.svg` | Lucide Icons and Contributors | https://lucide.dev (lucide-static v1.49.0; header kept in file) | ISC (`assets/icons/LICENSE-lucide.txt`) |  |
| `assets/icons/flip-vertical-2.svg` | Lucide Icons and Contributors | https://lucide.dev (lucide-static v1.49.0; header kept in file) | ISC (`assets/icons/LICENSE-lucide.txt`) |  |
| `assets/icons/folder-open.svg` | Lucide Icons and Contributors | https://lucide.dev (lucide-static v1.49.0; header kept in file) | ISC (`assets/icons/LICENSE-lucide.txt`) |  |
| `assets/icons/frame.svg` | Lucide Icons and Contributors | https://lucide.dev (lucide-static v1.49.0; header kept in file) | ISC (`assets/icons/LICENSE-lucide.txt`) |  |
| `assets/icons/grid-3x3.svg` | Lucide Icons and Contributors | https://lucide.dev (lucide-static v1.49.0; header kept in file) | ISC (`assets/icons/LICENSE-lucide.txt`) |  |
| `assets/icons/group.svg` | Lucide Icons and Contributors | https://lucide.dev (lucide-static v1.49.0; header kept in file) | ISC (`assets/icons/LICENSE-lucide.txt`) |  |
| `assets/icons/hand.svg` | Lucide Icons and Contributors | https://lucide.dev (lucide-static v1.49.0; header kept in file) | ISC (`assets/icons/LICENSE-lucide.txt`) |  |
| `assets/icons/hexagon.svg` | Lucide Icons and Contributors | https://lucide.dev (lucide-static v1.49.0; header kept in file) | ISC (`assets/icons/LICENSE-lucide.txt`) |  |
| `assets/icons/history.svg` | Lucide Icons and Contributors | https://lucide.dev (lucide-static v1.49.0; header kept in file) | ISC (`assets/icons/LICENSE-lucide.txt`) |  |
| `assets/icons/house.svg` | Lucide Icons and Contributors | https://lucide.dev (lucide-static v1.49.0; header kept in file) | ISC (`assets/icons/LICENSE-lucide.txt`) |  |
| `assets/icons/image.svg` | Lucide Icons and Contributors | https://lucide.dev (lucide-static v1.49.0; header kept in file) | ISC (`assets/icons/LICENSE-lucide.txt`) |  |
| `assets/icons/info.svg` | Lucide Icons and Contributors | https://lucide.dev (lucide-static v1.49.0; header kept in file) | ISC; derived from Feather, also MIT (`assets/icons/LICENSE-lucide.txt`) |  |
| `assets/icons/lasso.svg` | Lucide Icons and Contributors | https://lucide.dev (lucide-static v1.49.0; header kept in file) | ISC (`assets/icons/LICENSE-lucide.txt`) |  |
| `assets/icons/layers.svg` | Lucide Icons and Contributors | https://lucide.dev (lucide-static v1.49.0; header kept in file) | ISC (`assets/icons/LICENSE-lucide.txt`) |  |
| `assets/icons/layout-grid.svg` | Lucide Icons and Contributors | https://lucide.dev (lucide-static v1.49.0; header kept in file) | ISC (`assets/icons/LICENSE-lucide.txt`) |  |
| `assets/icons/library.svg` | Lucide Icons and Contributors | https://lucide.dev (lucide-static v1.49.0; header kept in file) | ISC (`assets/icons/LICENSE-lucide.txt`) |  |
| `assets/icons/link-2-off.svg` | Lucide Icons and Contributors | https://lucide.dev (lucide-static v1.49.0; header kept in file) | ISC (`assets/icons/LICENSE-lucide.txt`) |  |
| `assets/icons/link.svg` | Lucide Icons and Contributors | https://lucide.dev (lucide-static v1.49.0; header kept in file) | ISC; derived from Feather, also MIT (`assets/icons/LICENSE-lucide.txt`) |  |
| `assets/icons/external-link.svg` | Lucide Icons and Contributors | https://lucide.dev (lucide-static v1.49.0; header kept in file) | ISC; derived from Feather, also MIT (`assets/icons/LICENSE-lucide.txt`) | Help → app page link |
| `assets/icons/git-branch.svg` | Lucide Icons and Contributors | https://lucide.dev (lucide-static v1.49.0; header kept in file) | ISC (`assets/icons/LICENSE-lucide.txt`) | Help → GitHub link |
| `assets/icons/globe.svg` | Lucide Icons and Contributors | https://lucide.dev (lucide-static v1.49.0; header kept in file) | ISC (`assets/icons/LICENSE-lucide.txt`) | Help → website link |
| `assets/icons/message-circle.svg` | Lucide Icons and Contributors | https://lucide.dev (lucide-static v1.49.0; header kept in file) | ISC (`assets/icons/LICENSE-lucide.txt`) | Discord button and Help → Discord link |
| `assets/icons/lock-open.svg` | Lucide Icons and Contributors | https://lucide.dev (lucide-static v1.49.0; header kept in file) | ISC (`assets/icons/LICENSE-lucide.txt`) |  |
| `assets/icons/lock.svg` | Lucide Icons and Contributors | https://lucide.dev (lucide-static v1.49.0; header kept in file) | ISC; derived from Feather, also MIT (`assets/icons/LICENSE-lucide.txt`) |  |
| `assets/icons/map.svg` | Lucide Icons and Contributors | https://lucide.dev (lucide-static v1.49.0; header kept in file) | ISC (`assets/icons/LICENSE-lucide.txt`) |  |
| `assets/icons/maximize-2.svg` | Lucide Icons and Contributors | https://lucide.dev (lucide-static v1.49.0; header kept in file) | ISC (`assets/icons/LICENSE-lucide.txt`) |  |
| `assets/icons/menu.svg` | Lucide Icons and Contributors | https://lucide.dev (lucide-static v1.49.0; header kept in file) | ISC (`assets/icons/LICENSE-lucide.txt`) |  |
| `assets/icons/minus.svg` | Lucide Icons and Contributors | https://lucide.dev (lucide-static v1.49.0; header kept in file) | ISC; derived from Feather, also MIT (`assets/icons/LICENSE-lucide.txt`) |  |
| `assets/icons/monitor.svg` | Lucide Icons and Contributors | https://lucide.dev (lucide-static v1.49.0; header kept in file) | ISC; derived from Feather, also MIT (`assets/icons/LICENSE-lucide.txt`) |  |
| `assets/icons/move-diagonal-2.svg` | Lucide Icons and Contributors | https://lucide.dev (lucide-static v1.49.0; header kept in file) | ISC (`assets/icons/LICENSE-lucide.txt`) |  |
| `assets/icons/move.svg` | Lucide Icons and Contributors | https://lucide.dev (lucide-static v1.49.0; header kept in file) | ISC; derived from Feather, also MIT (`assets/icons/LICENSE-lucide.txt`) |  |
| `assets/icons/paint-bucket.svg` | Lucide Icons and Contributors | https://lucide.dev (lucide-static v1.49.0; header kept in file) | ISC (`assets/icons/LICENSE-lucide.txt`) |  |
| `assets/icons/paintbrush.svg` | Lucide Icons and Contributors | https://lucide.dev (lucide-static v1.49.0; header kept in file) | ISC (`assets/icons/LICENSE-lucide.txt`) |  |
| `assets/icons/palette.svg` | Lucide Icons and Contributors | https://lucide.dev (lucide-static v1.49.0; header kept in file) | ISC (`assets/icons/LICENSE-lucide.txt`) |  |
| `assets/icons/pen-tool.svg` | Lucide Icons and Contributors | https://lucide.dev (lucide-static v1.49.0; header kept in file) | ISC (`assets/icons/LICENSE-lucide.txt`) |  |
| `assets/icons/pen-tool-add.svg` | Lucide Icons and Contributors; badge by Pupster Vector contributors | https://lucide.dev (lucide-static v1.49.0 `pen-tool`; header kept in file) | ISC (`assets/icons/LICENSE-lucide.txt`) | Lucide's pen-tool with a plus badge |
| `assets/icons/pen-tool-delete.svg` | Lucide Icons and Contributors; badge by Pupster Vector contributors | https://lucide.dev (lucide-static v1.49.0 `pen-tool`; header kept in file) | ISC (`assets/icons/LICENSE-lucide.txt`) | Lucide's pen-tool with a minus badge |
| `assets/icons/pencil.svg` | Lucide Icons and Contributors | https://lucide.dev (lucide-static v1.49.0; header kept in file) | ISC (`assets/icons/LICENSE-lucide.txt`) |  |
| `assets/icons/pilcrow.svg` | Lucide Icons and Contributors | https://lucide.dev (lucide-static v1.49.0; header kept in file) | ISC (`assets/icons/LICENSE-lucide.txt`) |  |
| `assets/icons/pin.svg` | Lucide Icons and Contributors | https://lucide.dev (lucide-static v1.49.0; header kept in file) | ISC (`assets/icons/LICENSE-lucide.txt`) |  |
| `assets/icons/pipette.svg` | Lucide Icons and Contributors | https://lucide.dev (lucide-static v1.49.0; header kept in file) | ISC (`assets/icons/LICENSE-lucide.txt`) |  |
| `assets/icons/plus.svg` | Lucide Icons and Contributors | https://lucide.dev (lucide-static v1.49.0; header kept in file) | ISC; derived from Feather, also MIT (`assets/icons/LICENSE-lucide.txt`) |  |
| `assets/icons/printer.svg` | Lucide Icons and Contributors | https://lucide.dev (lucide-static v1.49.0; header kept in file) | ISC (`assets/icons/LICENSE-lucide.txt`) |  |
| `assets/icons/redo-2.svg` | Lucide Icons and Contributors | https://lucide.dev (lucide-static v1.49.0; header kept in file) | ISC (`assets/icons/LICENSE-lucide.txt`) |  |
| `assets/icons/rotate-3d.svg` | Lucide Icons and Contributors | https://lucide.dev (lucide-static v1.49.0; header kept in file) | ISC (`assets/icons/LICENSE-lucide.txt`) |  |
| `assets/icons/rotate-ccw.svg` | Lucide Icons and Contributors | https://lucide.dev (lucide-static v1.49.0; header kept in file) | ISC (`assets/icons/LICENSE-lucide.txt`) |  |
| `assets/icons/rotate-cw.svg` | Lucide Icons and Contributors | https://lucide.dev (lucide-static v1.49.0; header kept in file) | ISC (`assets/icons/LICENSE-lucide.txt`) |  |
| `assets/icons/ruler.svg` | Lucide Icons and Contributors | https://lucide.dev (lucide-static v1.49.0; header kept in file) | ISC (`assets/icons/LICENSE-lucide.txt`) |  |
| `assets/icons/save.svg` | Lucide Icons and Contributors | https://lucide.dev (lucide-static v1.49.0; header kept in file) | ISC (`assets/icons/LICENSE-lucide.txt`) |  |
| `assets/icons/scaling.svg` | Lucide Icons and Contributors | https://lucide.dev (lucide-static v1.49.0; header kept in file) | ISC (`assets/icons/LICENSE-lucide.txt`) |  |
| `assets/icons/scissors.svg` | Lucide Icons and Contributors | https://lucide.dev (lucide-static v1.49.0; header kept in file) | ISC (`assets/icons/LICENSE-lucide.txt`) |  |
| `assets/icons/search.svg` | Lucide Icons and Contributors | https://lucide.dev (lucide-static v1.49.0; header kept in file) | ISC; derived from Feather, also MIT (`assets/icons/LICENSE-lucide.txt`) |  |
| `assets/icons/settings.svg` | Lucide Icons and Contributors | https://lucide.dev (lucide-static v1.49.0; header kept in file) | ISC (`assets/icons/LICENSE-lucide.txt`) |  |
| `assets/icons/shapes.svg` | Lucide Icons and Contributors | https://lucide.dev (lucide-static v1.49.0; header kept in file) | ISC (`assets/icons/LICENSE-lucide.txt`) |  |
| `assets/icons/share-2.svg` | Lucide Icons and Contributors | https://lucide.dev (lucide-static v1.49.0; header kept in file) | ISC (`assets/icons/LICENSE-lucide.txt`) |  |
| `assets/icons/slice.svg` | Lucide Icons and Contributors | https://lucide.dev (lucide-static v1.49.0; header kept in file) | ISC (`assets/icons/LICENSE-lucide.txt`) |  |
| `assets/icons/sparkles.svg` | Lucide Icons and Contributors | https://lucide.dev (lucide-static v1.49.0; header kept in file) | ISC (`assets/icons/LICENSE-lucide.txt`) |  |
| `assets/icons/spline-pointer.svg` | Lucide Icons and Contributors | https://lucide.dev (lucide-static v1.49.0; header kept in file) | ISC (`assets/icons/LICENSE-lucide.txt`) |  |
| `assets/icons/spline.svg` | Lucide Icons and Contributors | https://lucide.dev (lucide-static v1.49.0; header kept in file) | ISC (`assets/icons/LICENSE-lucide.txt`) |  |
| `assets/icons/spray-can.svg` | Lucide Icons and Contributors | https://lucide.dev (lucide-static v1.49.0; header kept in file) | ISC (`assets/icons/LICENSE-lucide.txt`) |  |
| `assets/icons/square-dashed.svg` | Lucide Icons and Contributors | https://lucide.dev (lucide-static v1.49.0; header kept in file) | ISC (`assets/icons/LICENSE-lucide.txt`) |  |
| `assets/icons/square.svg` | Lucide Icons and Contributors | https://lucide.dev (lucide-static v1.49.0; header kept in file) | ISC; derived from Feather, also MIT (`assets/icons/LICENSE-lucide.txt`) |  |
| `assets/icons/squares-exclude.svg` | Lucide Icons and Contributors | https://lucide.dev (lucide-static v1.49.0; header kept in file) | ISC (`assets/icons/LICENSE-lucide.txt`) |  |
| `assets/icons/squares-intersect.svg` | Lucide Icons and Contributors | https://lucide.dev (lucide-static v1.49.0; header kept in file) | ISC (`assets/icons/LICENSE-lucide.txt`) |  |
| `assets/icons/squares-subtract.svg` | Lucide Icons and Contributors | https://lucide.dev (lucide-static v1.49.0; header kept in file) | ISC (`assets/icons/LICENSE-lucide.txt`) |  |
| `assets/icons/squares-unite.svg` | Lucide Icons and Contributors | https://lucide.dev (lucide-static v1.49.0; header kept in file) | ISC (`assets/icons/LICENSE-lucide.txt`) |  |
| `assets/icons/squircle.svg` | Lucide Icons and Contributors | https://lucide.dev (lucide-static v1.49.0; header kept in file) | ISC (`assets/icons/LICENSE-lucide.txt`) |  |
| `assets/icons/star.svg` | Lucide Icons and Contributors | https://lucide.dev (lucide-static v1.49.0; header kept in file) | ISC (`assets/icons/LICENSE-lucide.txt`) |  |
| `assets/icons/sun.svg` | Lucide Icons and Contributors | https://lucide.dev (lucide-static v1.49.0; header kept in file) | ISC (`assets/icons/LICENSE-lucide.txt`) |  |
| `assets/icons/swatch-book.svg` | Lucide Icons and Contributors | https://lucide.dev (lucide-static v1.49.0; header kept in file) | ISC (`assets/icons/LICENSE-lucide.txt`) |  |
| `assets/icons/text-cursor-input.svg` | Lucide Icons and Contributors | https://lucide.dev (lucide-static v1.49.0; header kept in file) | ISC (`assets/icons/LICENSE-lucide.txt`) |  |
| `assets/icons/tornado.svg` | Lucide Icons and Contributors | https://lucide.dev (lucide-static v1.49.0; header kept in file) | ISC (`assets/icons/LICENSE-lucide.txt`) |  |
| `assets/icons/trash-2.svg` | Lucide Icons and Contributors | https://lucide.dev (lucide-static v1.49.0; header kept in file) | ISC; derived from Feather, also MIT (`assets/icons/LICENSE-lucide.txt`) |  |
| `assets/icons/triangle.svg` | Lucide Icons and Contributors | https://lucide.dev (lucide-static v1.49.0; header kept in file) | ISC; derived from Feather, also MIT (`assets/icons/LICENSE-lucide.txt`) |  |
| `assets/icons/type.svg` | Lucide Icons and Contributors | https://lucide.dev (lucide-static v1.49.0; header kept in file) | ISC; derived from Feather, also MIT (`assets/icons/LICENSE-lucide.txt`) |  |
| `assets/icons/undo-2.svg` | Lucide Icons and Contributors | https://lucide.dev (lucide-static v1.49.0; header kept in file) | ISC (`assets/icons/LICENSE-lucide.txt`) |  |
| `assets/icons/ungroup.svg` | Lucide Icons and Contributors | https://lucide.dev (lucide-static v1.49.0; header kept in file) | ISC (`assets/icons/LICENSE-lucide.txt`) |  |
| `assets/icons/wand-sparkles.svg` | Lucide Icons and Contributors | https://lucide.dev (lucide-static v1.49.0; header kept in file) | ISC (`assets/icons/LICENSE-lucide.txt`) |  |
| `assets/icons/waves.svg` | Lucide Icons and Contributors | https://lucide.dev (lucide-static v1.49.0; header kept in file) | ISC (`assets/icons/LICENSE-lucide.txt`) |  |
| `assets/icons/x.svg` | Lucide Icons and Contributors | https://lucide.dev (lucide-static v1.49.0; header kept in file) | ISC; derived from Feather, also MIT (`assets/icons/LICENSE-lucide.txt`) |  |
| `assets/icons/zoom-in.svg` | Lucide Icons and Contributors | https://lucide.dev (lucide-static v1.49.0; header kept in file) | ISC; derived from Feather, also MIT (`assets/icons/LICENSE-lucide.txt`) |  |
| `docs/images/dusk-poster.png` | Pupster Vector contributors | Rendered by Pupster Vector from `examples/dusk-poster.pupster-vector` | MIT OR Apache-2.0 |  |
| `examples/dusk-poster.pupster-vector` | Pupster Vector contributors | Original artwork built through the Pupster Vector command API | MIT OR Apache-2.0 |  |
| `examples/dusk-poster.svg` | Pupster Vector contributors | SVG export of the above | MIT OR Apache-2.0 |  |
| `docs/images/shot-1-neon.png` | Pupster Vector contributors | Screenshot of Pupster Vector itself (Pupster Vector/Lucide UI icons only), editing `examples/neon-drive.pupster-vector` | MIT OR Apache-2.0 |  |
| `docs/images/shot-2-ribbons.png` | Pupster Vector contributors | Screenshot of Pupster Vector itself, editing `examples/ribbons.pupster-vector` | MIT OR Apache-2.0 |  |
| `docs/images/shot-3-sheet.png` | Pupster Vector contributors | Screenshot of Pupster Vector itself, editing `examples/feature-sheet.pupster-vector` | MIT OR Apache-2.0 |  |
| `docs/images/shot-4-bezier.png` | Pupster Vector contributors | Screenshot of Pupster Vector itself, editing `examples/feature-sheet.pupster-vector` | MIT OR Apache-2.0 |  |
| `docs/images/shot-5-perspective.png` | Pupster Vector contributors | Screenshot of Pupster Vector itself, editing `examples/perspective-city.pupster-vector` | MIT OR Apache-2.0 |  |
| `docs/images/art-neon-drive.png` | Pupster Vector contributors | Rendered by Pupster Vector from `examples/neon-drive.pupster-vector` | MIT OR Apache-2.0 |  |
| `docs/images/art-ribbons.png` | Pupster Vector contributors | Rendered by Pupster Vector from `examples/ribbons.pupster-vector` | MIT OR Apache-2.0 |  |
| `docs/images/art-pathfinder.png` | Pupster Vector contributors | Rendered by Pupster Vector from `examples/feature-sheet.pupster-vector` (artboard 1) | MIT OR Apache-2.0 |  |
| `docs/images/art-mesh.png` | Pupster Vector contributors | Rendered by Pupster Vector from `examples/feature-sheet.pupster-vector` (artboard 2) | MIT OR Apache-2.0 |  |
| `docs/images/art-repeat.png` | Pupster Vector contributors | Rendered by Pupster Vector from `examples/feature-sheet.pupster-vector` (artboard 3) | MIT OR Apache-2.0 |  |
| `docs/images/art-envelope.png` | Pupster Vector contributors | Rendered by Pupster Vector from `examples/feature-sheet.pupster-vector` (artboard 4) | MIT OR Apache-2.0 |  |
| `examples/neon-drive.pupster-vector` | Pupster Vector contributors | Original artwork built through the Pupster Vector command API | MIT OR Apache-2.0 |  |
| `examples/ribbons.pupster-vector` | Pupster Vector contributors | Original artwork built through the Pupster Vector command API | MIT OR Apache-2.0 |  |
| `examples/feature-sheet.pupster-vector` | Pupster Vector contributors | Original artwork built through the Pupster Vector command API | MIT OR Apache-2.0 |  |
| `examples/perspective-city.pupster-vector` | Pupster Vector contributors | Original artwork built through the Pupster Vector command API | MIT OR Apache-2.0 |  |


## Pupster branding replacements, 14 October 2026

Original product marks were removed. All below are Pupster assets, based on the existing Pupster website wordmark (Geist outlines, white/cyan/pink). Code and original contributor notices retain their licences.

| Path | Author | Source | Rights |
|---|---|---|---|
| `assets/app-icon/pupster-vector.ico` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/pupster-vector-1024.png` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/pupster-vector-small.svg` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/pupster-vector.icns` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/pupster-vector-macos-512.png` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/pupster-vector.svg` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/hicolor/16x16/apps/co.nz.pupster.vector.png` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/hicolor/32x32/apps/co.nz.pupster.vector.png` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/hicolor/64x64/apps/co.nz.pupster.vector.png` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/hicolor/24x24/apps/co.nz.pupster.vector.png` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/hicolor/512x512/apps/co.nz.pupster.vector.png` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/hicolor/scalable/apps/co.nz.pupster.vector.svg` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/hicolor/256x256/apps/co.nz.pupster.vector.png` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/hicolor/128x128/apps/co.nz.pupster.vector.png` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/hicolor/48x48/apps/co.nz.pupster.vector.png` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `docs/brand/pupster-logo-white.png` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `docs/brand/pupster-mark.svg` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `docs/brand/pupster-logo-white.svg` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `docs/brand/pupster-mark-black.png` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `docs/brand/pupster-mark.png` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `docs/brand/pupster-logo.png` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `docs/brand/pupster-mark-black.svg` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `docs/brand/pupster-logo.svg` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |


## Pupster branding replacements, 14 October 2026

Original product marks were removed. All below are Pupster assets, based on the existing Pupster website wordmark (Geist outlines, white/cyan/pink). Code and original contributor notices retain their licences.

| Path | Author | Source | Rights |
|---|---|---|---|
| `assets/app-icon/pupster-vector.ico` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/pupster-vector-1024.png` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/pupster-vector-small.svg` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/pupster-vector.icns` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/pupster-vector-macos-512.png` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/pupster-vector.svg` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/hicolor/16x16/apps/co.nz.pupster.vector.png` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/hicolor/32x32/apps/co.nz.pupster.vector.png` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/hicolor/64x64/apps/co.nz.pupster.vector.png` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/hicolor/24x24/apps/co.nz.pupster.vector.png` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/hicolor/512x512/apps/co.nz.pupster.vector.png` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/hicolor/scalable/apps/co.nz.pupster.vector.svg` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/hicolor/256x256/apps/co.nz.pupster.vector.png` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/hicolor/128x128/apps/co.nz.pupster.vector.png` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/hicolor/48x48/apps/co.nz.pupster.vector.png` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `docs/brand/pupster-logo-white.png` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `docs/brand/pupster-mark.svg` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `docs/brand/pupster-logo-white.svg` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `docs/brand/pupster-mark-black.png` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `docs/brand/pupster-mark.png` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `docs/brand/pupster-logo.png` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `docs/brand/pupster-mark-black.svg` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `docs/brand/pupster-logo.svg` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |

Pupster branding update: assets/app-icon/** and docs/brand/pupster-* use Judah Atkinson’s supplied Pupster logo and colour variants, authorised for this Pupster distribution. Pupster marks remain Pupster property. Original software licence and author notices remain unchanged.
