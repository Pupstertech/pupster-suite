# Asset attribution

Every non-code asset in this repository (images, icons, fonts, example files, presets) is listed here with its author, source and licence. `cargo xtask assets` (part of `cargo xtask ci`) fails if an asset file is missing from this table.

**Policy (mandatory):** Pupster Sheets contains **no Microsoft, Adobe, Avid or Autodesk iconography, images, artwork, fonts, templates, themes, table styles or sample files**. Every asset is original work by Pupster Sheets contributors or third-party material under an open licence (OSI open source, public domain / CC0, or Creative Commons that allows redistribution). Screenshots of Microsoft software are never committed. Font files are not added here: shared fonts live in [storytold/pupster-fonts](https://pupster.co.nz), an optional build input (`PUPSTER_FONTS_DIR`). The one exception is the Pupster brand files in `docs/brand/`: Pupster trademarks, not open source, used under `docs/brand/LICENSE-brand.txt`.

Generated-in-code art is original and has no file to list: the UI icon set (`crates/ui-egui/src/icons.rs`), themes (`crates/engine/src/cmd/view.rs`), cell styles (`crates/engine/src/cmd/format.rs`), table styles (`crates/engine/src/tables.rs`), chart palettes and the sample workbooks (`crates/engine/src/sample.rs`).

| Asset | Author | Source | Licence | Notes |
|---|---|---|---|---|
| `docs/brand/pupster-logo.svg` | Pupster Team | pupsterrules `assets/brand/` | Pupster brand terms (`docs/brand/LICENSE-brand.txt`) | Trademark, not open source |
| `docs/brand/pupster-logo.png` | Pupster Team | pupsterrules `assets/brand/` | Pupster brand terms | Trademark |
| `docs/brand/pupster-logo-white.svg` | Pupster Team | pupsterrules `assets/brand/` | Pupster brand terms | Trademark |
| `docs/brand/pupster-logo-white.png` | Pupster Team | pupsterrules `assets/brand/` | Pupster brand terms | Trademark |
| `docs/brand/pupster-mark.svg` | Pupster Team | pupsterrules `assets/brand/` | Pupster brand terms | Trademark |
| `docs/brand/pupster-mark.png` | Pupster Team | pupsterrules `assets/brand/` | Pupster brand terms | Trademark |
| `docs/brand/pupster-mark-black.svg` | Pupster Team | pupsterrules `assets/brand/` | Pupster brand terms | Trademark |
| `docs/brand/pupster-mark-black.png` | Pupster Team | pupsterrules `assets/brand/` | Pupster brand terms | Trademark |
| `docs/brand/LICENSE-brand.txt` | (licence text) | pupsterrules | — | |
| `assets/app-icon/pupster-sheets.svg` | Pupster Sheets contributors | original (hand-written SVG; `packaging/icons.sh`) | MIT OR Apache-2.0 (`assets/app-icon/LICENSE.txt`) | PLACEHOLDER app icon (ledger page); replaced by the owner's creature art later |
| `packaging/macos/dmg/background.svg` | @XusBadia | original (hand-written SVG, derived from the Pupster Sheets app icon `assets/app-icon/pupster-sheets.svg`, referenced via `<image>`, not copied; text is outlined glyph paths; `packaging/macos/dmg/generate.py` renders it to `background.tiff`) | MIT OR Apache-2.0 (`LICENSE-MIT`, `LICENSE-APACHE`) | Pupster Sheets macOS DMG window background for the Finder window; added 2026-10-08 |
| `packaging/macos/dmg/background.tiff` | @XusBadia | Rendered from `packaging/macos/dmg/background.svg` by `packaging/macos/dmg/generate.py` | MIT OR Apache-2.0 (`LICENSE-MIT`, `LICENSE-APACHE`) | 1x + 2x HiDPI TIFF for the macOS DMG window; includes the app icon (see its row) and LittleCMS's built-in sRGB profile ("No copyright, use freely") |
| `assets/app-icon/pupster-sheets-1024.png` | Pupster Sheets contributors | original (hand-written SVG; `packaging/icons.sh`) | MIT OR Apache-2.0 (`assets/app-icon/LICENSE.txt`) | Placeholder icon, rendered from pupster-sheets.svg |
| `assets/app-icon/pupster-sheets-macos-512.png` | Pupster Sheets contributors | original (hand-written SVG; `packaging/icons.sh`) | MIT OR Apache-2.0 (`assets/app-icon/LICENSE.txt`) | Placeholder icon, macOS grid render |
| `assets/app-icon/pupster-sheets.icns` | Pupster Sheets contributors | original (hand-written SVG; `packaging/icons.sh`) | MIT OR Apache-2.0 (`assets/app-icon/LICENSE.txt`) | Placeholder icon, macOS bundle icon |
| `assets/app-icon/pupster-sheets.ico` | Pupster Sheets contributors | original (hand-written SVG; `packaging/icons.sh`) | MIT OR Apache-2.0 (`assets/app-icon/LICENSE.txt`) | Placeholder icon, Windows exe icon |
| `assets/app-icon/hicolor/16x16/apps/co.nz.pupster.sheets.png` | Pupster Sheets contributors | original (hand-written SVG; `packaging/icons.sh`) | MIT OR Apache-2.0 (`assets/app-icon/LICENSE.txt`) | Placeholder icon, Linux hicolor render |
| `assets/app-icon/hicolor/24x24/apps/co.nz.pupster.sheets.png` | Pupster Sheets contributors | original (hand-written SVG; `packaging/icons.sh`) | MIT OR Apache-2.0 (`assets/app-icon/LICENSE.txt`) | Placeholder icon, Linux hicolor render |
| `assets/app-icon/hicolor/32x32/apps/co.nz.pupster.sheets.png` | Pupster Sheets contributors | original (hand-written SVG; `packaging/icons.sh`) | MIT OR Apache-2.0 (`assets/app-icon/LICENSE.txt`) | Placeholder icon, Linux hicolor render |
| `assets/app-icon/hicolor/48x48/apps/co.nz.pupster.sheets.png` | Pupster Sheets contributors | original (hand-written SVG; `packaging/icons.sh`) | MIT OR Apache-2.0 (`assets/app-icon/LICENSE.txt`) | Placeholder icon, Linux hicolor render |
| `assets/app-icon/hicolor/64x64/apps/co.nz.pupster.sheets.png` | Pupster Sheets contributors | original (hand-written SVG; `packaging/icons.sh`) | MIT OR Apache-2.0 (`assets/app-icon/LICENSE.txt`) | Placeholder icon, Linux hicolor render |
| `assets/app-icon/hicolor/128x128/apps/co.nz.pupster.sheets.png` | Pupster Sheets contributors | original (hand-written SVG; `packaging/icons.sh`) | MIT OR Apache-2.0 (`assets/app-icon/LICENSE.txt`) | Placeholder icon, Linux hicolor render |
| `assets/app-icon/hicolor/256x256/apps/co.nz.pupster.sheets.png` | Pupster Sheets contributors | original (hand-written SVG; `packaging/icons.sh`) | MIT OR Apache-2.0 (`assets/app-icon/LICENSE.txt`) | Placeholder icon, Linux hicolor render |
| `assets/app-icon/hicolor/512x512/apps/co.nz.pupster.sheets.png` | Pupster Sheets contributors | original (hand-written SVG; `packaging/icons.sh`) | MIT OR Apache-2.0 (`assets/app-icon/LICENSE.txt`) | Placeholder icon, Linux hicolor render |
| `assets/app-icon/hicolor/scalable/apps/co.nz.pupster.sheets.svg` | Pupster Sheets contributors | original (hand-written SVG; `packaging/icons.sh`) | MIT OR Apache-2.0 (`assets/app-icon/LICENSE.txt`) | Placeholder icon, copy of pupster-sheets.svg |
| `assets/app-icon/README.md` | Pupster Sheets contributors | original | MIT OR Apache-2.0 | Icon documentation |
| `assets/app-icon/LICENSE.txt` | (licence text) | original | — | Licence of the app icon files |
| `docs/images/hero-sales.png` | Pupster Sheets contributors | screenshot of Pupster Sheets rendered offscreen (`crates/ui-egui/examples/snapshot.rs`) showing an original sample workbook | MIT OR Apache-2.0 | README screenshot; no third-party content |
| `docs/images/budget.png` | Pupster Sheets contributors | screenshot of Pupster Sheets rendered offscreen (`crates/ui-egui/examples/snapshot.rs`) showing an original sample workbook | MIT OR Apache-2.0 | README screenshot; no third-party content |
| `docs/images/grades-formulas.png` | Pupster Sheets contributors | screenshot of Pupster Sheets rendered offscreen (`crates/ui-egui/examples/snapshot.rs`) showing an original sample workbook | MIT OR Apache-2.0 | README screenshot; no third-party content |
| `docs/images/dark-insert.png` | Pupster Sheets contributors | screenshot of Pupster Sheets rendered offscreen (`crates/ui-egui/examples/snapshot.rs`) showing an original sample workbook | MIT OR Apache-2.0 | README screenshot; no third-party content |
| `docs/images/pivot.png` | Pupster Sheets contributors | screenshot of Pupster Sheets rendered offscreen (`crates/ui-egui/examples/snapshot.rs`) showing an original sample workbook | MIT OR Apache-2.0 | README screenshot; no third-party content |
| `docs/images/format-chart.png` | Pupster Sheets contributors | screenshot of Pupster Sheets rendered offscreen (`crates/ui-egui/examples/snapshot.rs`) showing an original sample workbook | MIT OR Apache-2.0 | README screenshot; no third-party content |
| `docs/images/page-break.png` | Pupster Sheets contributors | screenshot of Pupster Sheets rendered offscreen (`crates/ui-egui/examples/snapshot.rs`) showing an original sample workbook | MIT OR Apache-2.0 | README screenshot; no third-party content |


## Pupster branding replacements, 14 October 2026

Original product marks were removed. All below are Pupster assets, based on the existing Pupster website wordmark (Geist outlines, white/cyan/pink). Code and original contributor notices retain their licences.

| Path | Author | Source | Rights |
|---|---|---|---|
| `assets/app-icon/pupster-sheets-1024.png` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/pupster-sheets.icns` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/pupster-sheets-macos-512.png` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/pupster-sheets.svg` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/pupster-sheets.ico` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/hicolor/16x16/apps/co.nz.pupster.sheets.png` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/hicolor/32x32/apps/co.nz.pupster.sheets.png` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/hicolor/64x64/apps/co.nz.pupster.sheets.png` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/hicolor/24x24/apps/co.nz.pupster.sheets.png` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/hicolor/512x512/apps/co.nz.pupster.sheets.png` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/hicolor/scalable/apps/co.nz.pupster.sheets.svg` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/hicolor/256x256/apps/co.nz.pupster.sheets.png` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/hicolor/128x128/apps/co.nz.pupster.sheets.png` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/hicolor/48x48/apps/co.nz.pupster.sheets.png` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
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
| `assets/app-icon/pupster-sheets-1024.png` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/pupster-sheets.icns` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/pupster-sheets-macos-512.png` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/pupster-sheets.svg` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/pupster-sheets.ico` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/hicolor/16x16/apps/co.nz.pupster.sheets.png` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/hicolor/32x32/apps/co.nz.pupster.sheets.png` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/hicolor/64x64/apps/co.nz.pupster.sheets.png` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/hicolor/24x24/apps/co.nz.pupster.sheets.png` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/hicolor/512x512/apps/co.nz.pupster.sheets.png` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/hicolor/scalable/apps/co.nz.pupster.sheets.svg` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/hicolor/256x256/apps/co.nz.pupster.sheets.png` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/hicolor/128x128/apps/co.nz.pupster.sheets.png` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/hicolor/48x48/apps/co.nz.pupster.sheets.png` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `docs/brand/pupster-logo-white.png` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `docs/brand/pupster-mark.svg` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `docs/brand/pupster-logo-white.svg` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `docs/brand/pupster-mark-black.png` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `docs/brand/pupster-mark.png` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `docs/brand/pupster-logo.png` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `docs/brand/pupster-mark-black.svg` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `docs/brand/pupster-logo.svg` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |

Pupster branding update: assets/app-icon/** and docs/brand/pupster-* use Judah Atkinson’s supplied Pupster logo and colour variants, authorised for this Pupster distribution. Pupster marks remain Pupster property. Original software licence and author notices remain unchanged.

Pupster brand marks in docs/brand are owner-supplied Pupster assets. See docs/brand/LICENSE-brand.txt. They replace the original project brand assets.
