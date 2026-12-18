# Attribution

Every asset bundled with or committed to Pupster Sound is listed here with its author, source and
license. `cargo xtask assets` fails CI when a tracked asset file has no row.

**Rule:** no Avid, Pro Tools, Adobe or other proprietary icons, images, sounds or presets — ever.
Assets must be original, public domain (CC0) or permissively licensed. See `AGENTS.md`.

## Icons

All UI icons (tools, transport, track buttons) are drawn procedurally in
`crates/ui-egui/src/icons.rs` by the Pupster Sound contributors (MIT OR Apache-2.0). No UI icon image
files are used. The app icon (`assets/app-icon/`, a singing nightingale drawn as original SVG by
the Pupster Sound contributors) is listed under Files below.

## Audio

The demo session's audio (drums, bass, pad) and its MIDI parts are synthesised in code in
`crates/engine/src/demo.rs` by the Pupster Sound contributors (MIT OR Apache-2.0). No sample files
are bundled.

## Fonts

Pupster Sound bundles no font files. It uses the default fonts shipped inside the `egui` crate
(Ubuntu-Light: Ubuntu Font Licence 1.0; Hack: MIT; Noto Emoji: OFL-1.1; emoji-icon-font: OFL-1.1/MIT)
and, at runtime, the operating system's own UI fonts when available (never redistributed).

## Files

| Path | Author | Source | License |
|---|---|---|---|
| `docs/brand/pupster-logo.svg` | Pupster Team | pupsterrules `assets/brand/` | Pupster brand terms (`docs/brand/LICENSE-brand.txt`) |
| `docs/brand/pupster-logo.png` | Pupster Team | pupsterrules `assets/brand/` | Pupster brand terms |
| `docs/brand/pupster-logo-white.svg` | Pupster Team | pupsterrules `assets/brand/` | Pupster brand terms |
| `docs/brand/pupster-logo-white.png` | Pupster Team | pupsterrules `assets/brand/` | Pupster brand terms |
| `docs/brand/pupster-mark.svg` | Pupster Team | pupsterrules `assets/brand/` | Pupster brand terms |
| `docs/brand/pupster-mark.png` | Pupster Team | pupsterrules `assets/brand/` | Pupster brand terms |
| `docs/brand/pupster-mark-black.svg` | Pupster Team | pupsterrules `assets/brand/` | Pupster brand terms |
| `docs/brand/pupster-mark-black.png` | Pupster Team | pupsterrules `assets/brand/` | Pupster brand terms |
| `assets/app-icon/icon.svg` | Pupster Sound contributors | original (hand-placed SVG paths; placeholder app icon) | MIT OR Apache-2.0 |
| `packaging/macos/dmg/` (all files) | @XusBadia | original (macOS DMG window background and layout, from the app icon; see `packaging/macos/dmg/README.md`) | MIT OR Apache-2.0 |
| `assets/app-icon/pupster-sound-1024.png` | Pupster Sound contributors | original, rendered from `icon.svg` | MIT OR Apache-2.0 |
| `assets/app-icon/pupster-sound-macos-512.png` | Pupster Sound contributors | original, rendered from `icon.svg` | MIT OR Apache-2.0 |
| `assets/app-icon/pupster-sound.icns` | Pupster Sound contributors | original, rendered from `icon.svg` | MIT OR Apache-2.0 |
| `assets/app-icon/pupster-sound.ico` | Pupster Sound contributors | original, rendered from `icon.svg` | MIT OR Apache-2.0 |
| `assets/app-icon/hicolor/` | Pupster Sound contributors | original, rendered from `icon.svg` (16–512 px PNGs and the scalable SVG) | MIT OR Apache-2.0 |
| `docs/images/` | Pupster Sound contributors | screenshots of Pupster Sound rendered from the synthesised demo session | MIT OR Apache-2.0 |


## Pupster branding replacements, 14 October 2026

Original product marks were removed. All below are Pupster assets, based on the existing Pupster website wordmark (Geist outlines, white/cyan/pink). Code and original contributor notices retain their licences.

| Path | Author | Source | Rights |
|---|---|---|---|
| `assets/app-icon/pupster-sound-1024.png` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/icon.svg` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/pupster-sound.icns` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/pupster-sound.ico` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/pupster-sound-macos-512.png` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/hicolor/16x16/apps/co.nz.pupster.sound.png` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/hicolor/32x32/apps/co.nz.pupster.sound.png` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/hicolor/64x64/apps/co.nz.pupster.sound.png` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/hicolor/24x24/apps/co.nz.pupster.sound.png` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/hicolor/512x512/apps/co.nz.pupster.sound.png` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/hicolor/scalable/apps/co.nz.pupster.sound.svg` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/hicolor/256x256/apps/co.nz.pupster.sound.png` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/hicolor/128x128/apps/co.nz.pupster.sound.png` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/hicolor/48x48/apps/co.nz.pupster.sound.png` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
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
| `assets/app-icon/pupster-sound-1024.png` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/icon.svg` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/pupster-sound.icns` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/pupster-sound.ico` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/pupster-sound-macos-512.png` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/hicolor/16x16/apps/co.nz.pupster.sound.png` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/hicolor/32x32/apps/co.nz.pupster.sound.png` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/hicolor/64x64/apps/co.nz.pupster.sound.png` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/hicolor/24x24/apps/co.nz.pupster.sound.png` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/hicolor/512x512/apps/co.nz.pupster.sound.png` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/hicolor/scalable/apps/co.nz.pupster.sound.svg` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/hicolor/256x256/apps/co.nz.pupster.sound.png` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/hicolor/128x128/apps/co.nz.pupster.sound.png` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/hicolor/48x48/apps/co.nz.pupster.sound.png` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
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
