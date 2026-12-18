# Asset attribution

Every non-code asset in this repository (images, icons, fonts, example drawings, presets) is listed
here with its author, source and licence. `cargo xtask assets` (part of `cargo xtask ci`) fails if
an asset file is missing from this table.

**Policy (mandatory):** Pupster CAD contains **no Autodesk, Adobe or Avid iconography, images,
artwork, fonts, hatch patterns, linetypes, templates or presets.** Every asset is original work by
Pupster CAD contributors or third-party material under an open licence (OSI open source, public domain
/ CC0, or Creative Commons that allows redistribution). Screenshots of Autodesk software are never
committed. Font files are not added here: shared fonts live in
[storytold/pupster-fonts](https://pupster.co.nz), an optional build input. The one
exception is the Pupster brand in `docs/brand/`: Pupster trademarks, not open source, used under
`docs/brand/LICENSE-brand.txt`.

Generated-in-code assets are original and have no file to list:
- the UI icon set (`crates/ui-egui/src/icons.rs`);
- the "Pupster CAD Stroke" single-stroke drafting font (`crates/fonts/src/stroke.rs`);
- the standard linetype and hatch-pattern libraries (`crates/doc/src/library.rs`; industry-common
  names, our own dash/spacing values);
- the colour index palette, generated from its structure (`crates/color/src/lib.rs`);
- the sample drawings (`crates/engine/src/sample.rs`).

| Asset | Author | Source | Licence | Notes |
|---|---|---|---|---|
| `assets/app-icon/hicolor/128x128/apps/co.nz.pupster.cad.png` | Pupster CAD contributors | generated from `assets/app-icon/pupster-cad-1024.png` | MIT OR Apache-2.0 | Linux hicolor icon |
| `assets/app-icon/hicolor/16x16/apps/co.nz.pupster.cad.png` | Pupster CAD contributors | generated from `assets/app-icon/pupster-cad-1024.png` | MIT OR Apache-2.0 | Linux hicolor icon |
| `assets/app-icon/hicolor/24x24/apps/co.nz.pupster.cad.png` | Pupster CAD contributors | generated from `assets/app-icon/pupster-cad-1024.png` | MIT OR Apache-2.0 | Linux hicolor icon |
| `assets/app-icon/hicolor/256x256/apps/co.nz.pupster.cad.png` | Pupster CAD contributors | generated from `assets/app-icon/pupster-cad-1024.png` | MIT OR Apache-2.0 | Linux hicolor icon |
| `assets/app-icon/hicolor/32x32/apps/co.nz.pupster.cad.png` | Pupster CAD contributors | generated from `assets/app-icon/pupster-cad-1024.png` | MIT OR Apache-2.0 | Linux hicolor icon |
| `assets/app-icon/hicolor/48x48/apps/co.nz.pupster.cad.png` | Pupster CAD contributors | generated from `assets/app-icon/pupster-cad-1024.png` | MIT OR Apache-2.0 | Linux hicolor icon |
| `assets/app-icon/hicolor/512x512/apps/co.nz.pupster.cad.png` | Pupster CAD contributors | generated from `assets/app-icon/pupster-cad-1024.png` | MIT OR Apache-2.0 | Linux hicolor icon |
| `assets/app-icon/hicolor/64x64/apps/co.nz.pupster.cad.png` | Pupster CAD contributors | generated from `assets/app-icon/pupster-cad-1024.png` | MIT OR Apache-2.0 | Linux hicolor icon |
| `assets/app-icon/pupster-cad.icns` | Pupster CAD contributors | generated (packaging/icons.sh) | MIT OR Apache-2.0 | macOS icon |
| `assets/app-icon/pupster-cad.ico` | Pupster CAD contributors | generated (packaging/icons.sh) | MIT OR Apache-2.0 | Windows icon |
| `assets/app-icon/pupster-cad-64.png` | Pupster CAD contributors | generated | MIT OR Apache-2.0 | |
| `assets/app-icon/pupster-cad-256.png` | Pupster CAD contributors | generated | MIT OR Apache-2.0 | |
| `assets/app-icon/pupster-cad-1024.png` | Pupster CAD contributors | generated | MIT OR Apache-2.0 | |
| `assets/app-icon/pupster-cad-macos-512.png` | Pupster CAD contributors | generated (macOS margin variant) | MIT OR Apache-2.0 | |
| `packaging/macos/dmg/background.svg` | @XusBadia | original work for this repository (2026-10-08), "Pupster CAD macOS DMG window background"; derived from the Pupster CAD app icon (`assets/app-icon/`, referenced via `<image>`, not copied); text is outlined Inter / JetBrains Mono glyph paths (OFL fonts the project already uses); no third-party material modified | MIT OR Apache-2.0 (same as the code: `LICENSE-MIT`, `LICENSE-APACHE`) | Finder window background of the macOS DMG; `packaging/macos/dmg/generate.py` renders it to `background.tiff` (see `packaging/macos/dmg/README.md`) |
| `packaging/macos/dmg/background.tiff` | @XusBadia | Rendered from `packaging/macos/dmg/background.svg` by `packaging/macos/dmg/generate.py` | MIT OR Apache-2.0 (same as the code: `LICENSE-MIT`, `LICENSE-APACHE`) | 1x + 2x HiDPI TIFF for the macOS DMG window; includes the app icon (see its row) and LittleCMS's built-in sRGB profile ("No copyright, use freely") |
| `examples/apartment.dxf` | Pupster CAD contributors | sample drawing made with pupster-cad-cli commands | MIT OR Apache-2.0 | Original |
| `docs/images/ui-apartment.png` | Pupster CAD contributors | screenshot of Pupster CAD itself (examples/apartment.dxf) | MIT OR Apache-2.0 | Original; no Autodesk UI |
| `docs/images/ui-layout.png` | Pupster CAD contributors | screenshot of Pupster CAD itself (a layout of examples/apartment.dxf) | MIT OR Apache-2.0 | Original; no Autodesk UI |
| `docs/images/ui-bracket.png` | Pupster CAD contributors | screenshot of Pupster CAD itself (sample drawing generated in code) | MIT OR Apache-2.0 | Original; no Autodesk UI |
| `docs/brand/pupster-logo-white.png` | Pupster Team | storytold/pupsterrules `assets/brand/` | Pupster brand terms (`docs/brand/LICENSE-brand.txt`) | Trademark, not open source |
| `docs/brand/pupster-logo-white.svg` | Pupster Team | storytold/pupsterrules `assets/brand/` | Pupster brand terms (`docs/brand/LICENSE-brand.txt`) | Trademark, not open source |
| `docs/brand/pupster-logo.png` | Pupster Team | storytold/pupsterrules `assets/brand/` | Pupster brand terms (`docs/brand/LICENSE-brand.txt`) | Trademark, not open source |
| `docs/brand/pupster-logo.svg` | Pupster Team | storytold/pupsterrules `assets/brand/` | Pupster brand terms (`docs/brand/LICENSE-brand.txt`) | Trademark, not open source |
| `docs/brand/pupster-mark-black.png` | Pupster Team | storytold/pupsterrules `assets/brand/` | Pupster brand terms (`docs/brand/LICENSE-brand.txt`) | Trademark, not open source |
| `docs/brand/pupster-mark-black.svg` | Pupster Team | storytold/pupsterrules `assets/brand/` | Pupster brand terms (`docs/brand/LICENSE-brand.txt`) | Trademark, not open source |
| `docs/brand/pupster-mark.png` | Pupster Team | storytold/pupsterrules `assets/brand/` | Pupster brand terms (`docs/brand/LICENSE-brand.txt`) | Trademark, not open source |
| `docs/brand/pupster-mark.svg` | Pupster Team | storytold/pupsterrules `assets/brand/` | Pupster brand terms (`docs/brand/LICENSE-brand.txt`) | Trademark, not open source |

## Interface translations

| Asset | Author | Source | Licence | Notes |
|---|---|---|---|---|
| `crates/ui-egui/src/i18n/uk.tsv` | @dmatviichuk | Original Ukrainian translations of Pupster CAD English strings | MIT OR Apache-2.0 (`LICENSE-MIT`, `LICENSE-APACHE`) | No proprietary localization resources copied |
| `crates/ui-egui/src/i18n/de.tsv` | the Pupster CAD contributors | Original German translations of Pupster CAD English strings | MIT OR Apache-2.0 (`LICENSE-MIT`, `LICENSE-APACHE`) | No proprietary localization resources copied |
| `crates/ui-egui/src/i18n/es.tsv` | @PedroGuille | Original Spanish translations of Pupster CAD English strings | MIT OR Apache-2.0 (`LICENSE-MIT`, `LICENSE-APACHE`) | No proprietary localization resources copied |
| `crates/ui-egui/src/i18n/pt_br.tsv` | @WladmirJunior | Original Brazilian Portuguese translations of Pupster CAD English strings | MIT OR Apache-2.0 (`LICENSE-MIT`, `LICENSE-APACHE`) | No proprietary localization resources copied |
| `crates/ui-egui/src/i18n/cs.tsv` | @Losminek (AI-assisted) | Original Czech translations of Pupster CAD English strings | MIT OR Apache-2.0 (`LICENSE-MIT`, `LICENSE-APACHE`) | No proprietary localization resources copied |
| `crates/ui-egui/src/i18n/ru.tsv` | @pechnikov2026-star | Original Russian translations of Pupster CAD English strings | MIT OR Apache-2.0 (`LICENSE-MIT`, `LICENSE-APACHE`) | No proprietary localization resources copied |
| `crates/ui-egui/src/i18n/fr.tsv` | @pechnikov2026-star | Original French translations of Pupster CAD English strings | MIT OR Apache-2.0 (`LICENSE-MIT`, `LICENSE-APACHE`) | No proprietary localization resources copied |
| `crates/ui-egui/src/i18n/zh.tsv` | @mayloglog | Original Simplified Chinese translations of Pupster CAD English strings | MIT OR Apache-2.0 (`LICENSE-MIT`, `LICENSE-APACHE`) | No proprietary localization resources copied |


## Pupster branding replacements, 14 October 2026

Original product marks were removed. All below are Pupster assets, based on the existing Pupster website wordmark (Geist outlines, white/cyan/pink). Code and original contributor notices retain their licences.

| Path | Author | Source | Rights |
|---|---|---|---|
| `assets/app-icon/pupster-cad-64.png` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/pupster-cad-macos-512.png` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/pupster-cad.icns` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/pupster-cad-1024.png` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/pupster-cad.ico` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/pupster-cad-256.png` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/hicolor/16x16/apps/co.nz.pupster.cad.png` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/hicolor/32x32/apps/co.nz.pupster.cad.png` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/hicolor/64x64/apps/co.nz.pupster.cad.png` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/hicolor/24x24/apps/co.nz.pupster.cad.png` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/hicolor/512x512/apps/co.nz.pupster.cad.png` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/hicolor/256x256/apps/co.nz.pupster.cad.png` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/hicolor/128x128/apps/co.nz.pupster.cad.png` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/hicolor/48x48/apps/co.nz.pupster.cad.png` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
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
| `assets/app-icon/pupster-cad-64.png` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/pupster-cad-macos-512.png` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/pupster-cad.icns` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/pupster-cad-1024.png` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/pupster-cad.ico` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/pupster-cad-256.png` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/hicolor/16x16/apps/co.nz.pupster.cad.png` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/hicolor/32x32/apps/co.nz.pupster.cad.png` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/hicolor/64x64/apps/co.nz.pupster.cad.png` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/hicolor/24x24/apps/co.nz.pupster.cad.png` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/hicolor/512x512/apps/co.nz.pupster.cad.png` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/hicolor/256x256/apps/co.nz.pupster.cad.png` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/hicolor/128x128/apps/co.nz.pupster.cad.png` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/hicolor/48x48/apps/co.nz.pupster.cad.png` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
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
