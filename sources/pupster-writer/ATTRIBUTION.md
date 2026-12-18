# Asset attribution

Every non-code asset in this repository (fonts, icons, images, example documents) is listed here with its author, source and licence. `cargo xtask assets` (part of `cargo xtask ci`) fails if an asset file is missing from this table.

**Policy (mandatory):** Pupster Writer contains **no Microsoft, Adobe, Avid or Autodesk iconography, images, templates, themes, clip art, fonts or other assets**. Every asset is original work by Pupster Writer contributors or third-party material under an open licence (OSI open source, public domain / CC0, or a Creative Commons licence that allows redistribution). Screenshots of other vendors' software are never committed. New font files go to [storytold/pupster-fonts](https://pupster.co.nz), not this repo. The one exception is the Pupster brand files in `docs/brand/`: Pupster trademarks, not open source, used under `docs/brand/LICENSE-brand.txt`.

Generated-in-code art is original and has no file to list: the UI icon set (`crates/ui-egui/src/icons.rs`), the sample documents and templates (`crates/engine/src/sample.rs`), the table and style previews, and theme colours (`crates/engine/src/cmd/design.rs`).

| Asset | Author | Source | Licence | Notes |
|---|---|---|---|---|
| `assets/hyphenation/en-us.pat` | Pupster Design contributors (generated) | trained from the Moby list by Pupster Design's patgen | Public Domain (CC0-1.0) | Our own Liang hyphenation patterns (no TeX patterns) |
| `assets/hyphenation/en-us.dic` | Grady Ward (Moby Hyphenator II word list); converted by Pupster Design contributors | https://www.gutenberg.org/ebooks/3204 (file `mhyph.txt`, SHA-256 `eeb30474c86b8af3469035ec1a0913e35905325ca885290db9dfed9881e230ac`), via Pupster Design | Public Domain | ~165k words with break points; drives spelling and hyphenation |
| `assets/spelling/en-extra.txt` | Pupster Writer contributors | original word list written for this repository (common modern words the Moby list lacks); no other dictionary copied | MIT OR Apache-2.0 | ~220 lowercase English base forms supplementing spelling (#520) |
| `assets/hyphenation/pl.pat` | Hanna Kołodziejska, Bogusław Jackowski, Marek Ryćko (Polish TeX hyphenation patterns, 1987–1995); hyph-utf8 package | https://github.com/hyphenation/tex-hyphen (`hyph-utf8/tex/generic/hyph-utf8/patterns/tex/hyph-pl.tex`, SHA-256 `83ddbbd21bc06a44bc4f4a4c49c38782e809cff5f026b764c044daa29e818843`), bundled unmodified | MIT (the file is offered under MIT or Knuth's public-domain terms; Pupster Writer uses MIT, whose notice is in the file's header) | 4,053 Liang patterns and 20 exception words; Polish hyphenation |
| `assets/hyphenation/pt.pat` | Pedro J. de Rezende, J. Joao Dias Almeida, Leonardo Araujo, Aline Benevides (Portuguese TeX hyphenation patterns, 1987–2024); hyph-utf8 package | https://github.com/hyphenation/tex-hyphen (`hyph-utf8/tex/generic/hyph-utf8/patterns/tex/hyph-pt.tex`, SHA-256 `c110a39e501db372d1d755e1c64464321a2efa7d8e9617f66001000389b941f2`), bundled unmodified | BSD 3-clause (the file's licence header names it and carries the notice) | 426 Liang patterns and 2 exception words; Portuguese hyphenation |
| `assets/app-icon/pupster-writer-1024.png` | Pupster Writer contributors | original artwork drawn in SVG (`assets/app-icon/pupster-writer.svg`), rendered by `packaging/icons.sh` | MIT OR Apache-2.0 | Placeholder app icon until the Pupster Writer mascot drawing lands |
| `packaging/macos/dmg/background.svg` | @XusBadia | original work for this repository, derived from the Pupster Writer app icon (`assets/app-icon/pupster-writer.svg`, referenced via `<image>`, not copied); text is outlined Inter / JetBrains Mono glyph paths | MIT OR Apache-2.0, like the code ([`LICENSE-MIT`](LICENSE-MIT), [`LICENSE-APACHE`](LICENSE-APACHE)) | Pupster Writer macOS DMG window background (2026-10-08); used for the Finder window of the macOS DMG, rendered to `background.tiff` by `packaging/macos/dmg/generate.py` |
| `packaging/macos/dmg/background.tiff` | @XusBadia | Rendered from `packaging/macos/dmg/background.svg` by `packaging/macos/dmg/generate.py` | MIT OR Apache-2.0, like the code ([`LICENSE-MIT`](LICENSE-MIT), [`LICENSE-APACHE`](LICENSE-APACHE)) | 1x + 2x HiDPI TIFF for the macOS DMG window; includes the app icon (see its row) and LittleCMS's built-in sRGB profile ("No copyright, use freely") |
| `assets/app-icon/pupster-writer-macos-512.png` | Pupster Writer contributors | original artwork drawn in SVG (`assets/app-icon/pupster-writer.svg`), rendered by `packaging/icons.sh` | MIT OR Apache-2.0 | Placeholder app icon until the Pupster Writer mascot drawing lands |
| `assets/app-icon/pupster-writer.icns` | Pupster Writer contributors | original artwork drawn in SVG (`assets/app-icon/pupster-writer.svg`), rendered by `packaging/icons.sh` | MIT OR Apache-2.0 | Placeholder app icon until the Pupster Writer mascot drawing lands |
| `assets/app-icon/pupster-writer.ico` | Pupster Writer contributors | original artwork drawn in SVG (`assets/app-icon/pupster-writer.svg`), rendered by `packaging/icons.sh` | MIT OR Apache-2.0 | Placeholder app icon until the Pupster Writer mascot drawing lands |
| `assets/app-icon/pupster-writer.svg` | Pupster Writer contributors | original artwork drawn in SVG (`assets/app-icon/pupster-writer.svg`), rendered by `packaging/icons.sh` | MIT OR Apache-2.0 | Placeholder app icon until the Pupster Writer mascot drawing lands |
| `assets/app-icon/hicolor/16x16/apps/co.nz.pupster.writer.png` | Pupster Writer contributors | original artwork drawn in SVG (`assets/app-icon/pupster-writer.svg`), rendered by `packaging/icons.sh` | MIT OR Apache-2.0 | Placeholder app icon until the Pupster Writer mascot drawing lands |
| `assets/app-icon/hicolor/64x64/apps/co.nz.pupster.writer.png` | Pupster Writer contributors | original artwork drawn in SVG (`assets/app-icon/pupster-writer.svg`), rendered by `packaging/icons.sh` | MIT OR Apache-2.0 | Placeholder app icon until the Pupster Writer mascot drawing lands |
| `assets/app-icon/hicolor/32x32/apps/co.nz.pupster.writer.png` | Pupster Writer contributors | original artwork drawn in SVG (`assets/app-icon/pupster-writer.svg`), rendered by `packaging/icons.sh` | MIT OR Apache-2.0 | Placeholder app icon until the Pupster Writer mascot drawing lands |
| `assets/app-icon/hicolor/24x24/apps/co.nz.pupster.writer.png` | Pupster Writer contributors | original artwork drawn in SVG (`assets/app-icon/pupster-writer.svg`), rendered by `packaging/icons.sh` | MIT OR Apache-2.0 | Placeholder app icon until the Pupster Writer mascot drawing lands |
| `assets/app-icon/hicolor/128x128/apps/co.nz.pupster.writer.png` | Pupster Writer contributors | original artwork drawn in SVG (`assets/app-icon/pupster-writer.svg`), rendered by `packaging/icons.sh` | MIT OR Apache-2.0 | Placeholder app icon until the Pupster Writer mascot drawing lands |
| `assets/app-icon/hicolor/256x256/apps/co.nz.pupster.writer.png` | Pupster Writer contributors | original artwork drawn in SVG (`assets/app-icon/pupster-writer.svg`), rendered by `packaging/icons.sh` | MIT OR Apache-2.0 | Placeholder app icon until the Pupster Writer mascot drawing lands |
| `assets/app-icon/hicolor/scalable/apps/co.nz.pupster.writer.svg` | Pupster Writer contributors | original artwork drawn in SVG (`assets/app-icon/pupster-writer.svg`), rendered by `packaging/icons.sh` | MIT OR Apache-2.0 | Placeholder app icon until the Pupster Writer mascot drawing lands |
| `assets/app-icon/hicolor/48x48/apps/co.nz.pupster.writer.png` | Pupster Writer contributors | original artwork drawn in SVG (`assets/app-icon/pupster-writer.svg`), rendered by `packaging/icons.sh` | MIT OR Apache-2.0 | Placeholder app icon until the Pupster Writer mascot drawing lands |
| `assets/app-icon/hicolor/512x512/apps/co.nz.pupster.writer.png` | Pupster Writer contributors | original artwork drawn in SVG (`assets/app-icon/pupster-writer.svg`), rendered by `packaging/icons.sh` | MIT OR Apache-2.0 | Placeholder app icon until the Pupster Writer mascot drawing lands |
| `assets/fonts/Inter-Medium.ttf` | Rasmus Andersson / The Inter Project Authors | https://github.com/rsms/inter | OFL-1.1 (`assets/fonts/OFL-Inter.txt`) | Open-source typeface (Latin UI/document font, carried over from Pupster Design) |
| `assets/fonts/Inter-Regular.ttf` | Rasmus Andersson / The Inter Project Authors | https://github.com/rsms/inter | OFL-1.1 (`assets/fonts/OFL-Inter.txt`) | Open-source typeface (Latin UI/document font, carried over from Pupster Design) |
| `assets/fonts/Inter-SemiBold.ttf` | Rasmus Andersson / The Inter Project Authors | https://github.com/rsms/inter | OFL-1.1 (`assets/fonts/OFL-Inter.txt`) | Open-source typeface (Latin UI/document font, carried over from Pupster Design) |
| `assets/fonts/JetBrainsMono-Regular.ttf` | The JetBrains Mono Project Authors | https://github.com/JetBrains/JetBrainsMono | OFL-1.1 (`assets/fonts/OFL-JetBrainsMono.txt`) | Open-source typeface (Latin UI/document font, carried over from Pupster Design) |
| `assets/fonts/OFL-Inter.txt` | (licence text) | upstream project | — |  |
| `assets/fonts/OFL-JetBrainsMono.txt` | (licence text) | upstream project | — |  |
| `assets/fonts/OFL-SourceSans3.txt` | (licence text) | upstream project | — |  |
| `assets/fonts/OFL-SourceSerif4.txt` | (licence text) | upstream project | — |  |
| `assets/fonts/SourceSans3-Bold.ttf` | Paul D. Hunt / Frank Grießhammer, Adobe (released as open source) | https://github.com/adobe-fonts/source-sans · https://github.com/adobe-fonts/source-serif | OFL-1.1 (`assets/fonts/OFL-SourceSans3.txt`, `OFL-SourceSerif4.txt`) | Open-source typeface (Latin UI/document font, carried over from Pupster Design) |
| `assets/fonts/SourceSans3-It.ttf` | Paul D. Hunt / Frank Grießhammer, Adobe (released as open source) | https://github.com/adobe-fonts/source-sans · https://github.com/adobe-fonts/source-serif | OFL-1.1 (`assets/fonts/OFL-SourceSans3.txt`, `OFL-SourceSerif4.txt`) | Open-source typeface (Latin UI/document font, carried over from Pupster Design) |
| `assets/fonts/SourceSans3-Regular.ttf` | Paul D. Hunt / Frank Grießhammer, Adobe (released as open source) | https://github.com/adobe-fonts/source-sans · https://github.com/adobe-fonts/source-serif | OFL-1.1 (`assets/fonts/OFL-SourceSans3.txt`, `OFL-SourceSerif4.txt`) | Open-source typeface (Latin UI/document font, carried over from Pupster Design) |
| `assets/fonts/SourceSans3-Semibold.ttf` | Paul D. Hunt / Frank Grießhammer, Adobe (released as open source) | https://github.com/adobe-fonts/source-sans · https://github.com/adobe-fonts/source-serif | OFL-1.1 (`assets/fonts/OFL-SourceSans3.txt`, `OFL-SourceSerif4.txt`) | Open-source typeface (Latin UI/document font, carried over from Pupster Design) |
| `assets/fonts/SourceSerif4-Bold.ttf` | Paul D. Hunt / Frank Grießhammer, Adobe (released as open source) | https://github.com/adobe-fonts/source-sans · https://github.com/adobe-fonts/source-serif | OFL-1.1 (`assets/fonts/OFL-SourceSans3.txt`, `OFL-SourceSerif4.txt`) | Open-source typeface (Latin UI/document font, carried over from Pupster Design) |
| `assets/fonts/SourceSerif4-BoldIt.ttf` | Paul D. Hunt / Frank Grießhammer, Adobe (released as open source) | https://github.com/adobe-fonts/source-sans · https://github.com/adobe-fonts/source-serif | OFL-1.1 (`assets/fonts/OFL-SourceSans3.txt`, `OFL-SourceSerif4.txt`) | Open-source typeface (Latin UI/document font, carried over from Pupster Design) |
| `assets/fonts/SourceSerif4-It.ttf` | Paul D. Hunt / Frank Grießhammer, Adobe (released as open source) | https://github.com/adobe-fonts/source-sans · https://github.com/adobe-fonts/source-serif | OFL-1.1 (`assets/fonts/OFL-SourceSans3.txt`, `OFL-SourceSerif4.txt`) | Open-source typeface (Latin UI/document font, carried over from Pupster Design) |
| `assets/fonts/SourceSerif4-Regular.ttf` | Paul D. Hunt / Frank Grießhammer, Adobe (released as open source) | https://github.com/adobe-fonts/source-sans · https://github.com/adobe-fonts/source-serif | OFL-1.1 (`assets/fonts/OFL-SourceSans3.txt`, `OFL-SourceSerif4.txt`) | Open-source typeface (Latin UI/document font, carried over from Pupster Design) |
| `assets/fonts/SourceSerif4-Semibold.ttf` | Paul D. Hunt / Frank Grießhammer, Adobe (released as open source) | https://github.com/adobe-fonts/source-sans · https://github.com/adobe-fonts/source-serif | OFL-1.1 (`assets/fonts/OFL-SourceSans3.txt`, `OFL-SourceSerif4.txt`) | Open-source typeface (Latin UI/document font, carried over from Pupster Design) |
| `docs/images/review.png` | Pupster Writer contributors | screenshot of Pupster Writer itself (sample document written for Pupster Writer, rendered by `ui_shot`) | MIT OR Apache-2.0 | Original; no Microsoft UI or assets |
| `docs/images/references.png` | Pupster Writer contributors | screenshot of Pupster Writer itself (sample document written for Pupster Writer, rendered by `ui_shot`) | MIT OR Apache-2.0 | Original; no Microsoft UI or assets |
| `docs/images/hero.png` | Pupster Writer contributors | screenshot of Pupster Writer itself (sample document written for Pupster Writer, rendered by `ui_shot`) | MIT OR Apache-2.0 | Original; no Microsoft UI or assets |
| `docs/images/design.png` | Pupster Writer contributors | screenshot of Pupster Writer itself (sample document written for Pupster Writer, rendered by `ui_shot`) | MIT OR Apache-2.0 | Original; no Microsoft UI or assets |
| `docs/images/dark.png` | Pupster Writer contributors | screenshot of Pupster Writer itself (sample document written for Pupster Writer, rendered by `ui_shot`) | MIT OR Apache-2.0 | Original; no Microsoft UI or assets |
| `docs/images/backstage.png` | Pupster Writer contributors | screenshot of Pupster Writer itself (sample document written for Pupster Writer, rendered by `ui_shot`) | MIT OR Apache-2.0 | Original; no Microsoft UI or assets |
| `docs/images/layout.png` | Pupster Writer contributors | screenshot of Pupster Writer itself (sample document written for Pupster Writer, rendered by `ui_shot`) | MIT OR Apache-2.0 | Original; no Microsoft UI or assets |
| `docs/brand/LICENSE-brand.txt` | Pupster Team | pupsterrules `assets/brand/` | Pupster trademark, `docs/brand/LICENSE-brand.txt` | Not open source; usable unmodified only |
| `docs/brand/pupster-logo-white.png` | Pupster Team | pupsterrules `assets/brand/` | Pupster trademark, `docs/brand/LICENSE-brand.txt` | Not open source; usable unmodified only |
| `docs/brand/pupster-logo-white.svg` | Pupster Team | pupsterrules `assets/brand/` | Pupster trademark, `docs/brand/LICENSE-brand.txt` | Not open source; usable unmodified only |
| `docs/brand/pupster-logo.png` | Pupster Team | pupsterrules `assets/brand/` | Pupster trademark, `docs/brand/LICENSE-brand.txt` | Not open source; usable unmodified only |
| `docs/brand/pupster-logo.svg` | Pupster Team | pupsterrules `assets/brand/` | Pupster trademark, `docs/brand/LICENSE-brand.txt` | Not open source; usable unmodified only |
| `docs/brand/pupster-mark-black.png` | Pupster Team | pupsterrules `assets/brand/` | Pupster trademark, `docs/brand/LICENSE-brand.txt` | Not open source; usable unmodified only |
| `docs/brand/pupster-mark-black.svg` | Pupster Team | pupsterrules `assets/brand/` | Pupster trademark, `docs/brand/LICENSE-brand.txt` | Not open source; usable unmodified only |
| `docs/brand/pupster-mark.png` | Pupster Team | pupsterrules `assets/brand/` | Pupster trademark, `docs/brand/LICENSE-brand.txt` | Not open source; usable unmodified only |
| `docs/brand/pupster-mark.svg` | Pupster Team | pupsterrules `assets/brand/` | Pupster trademark, `docs/brand/LICENSE-brand.txt` | Not open source; usable unmodified only |
| pupster-fonts (optional build input, not files in this repo): BIZ UDPGothic, BIZ UDMincho, Shippori Mincho, Noto Sans CJK SC, Noto Sans Arabic | see https://pupster.co.nz | embedded only when built with `PUPSTER_FONTS_DIR` (all official releases) | OFL-1.1 | Japanese and Chinese UI, Japanese document fallback |
| `crates/ui-egui/src/i18n/uk.tsv` | @dmatviichuk with Codex | Original translation from the English interface labels in this repository; no other product localisation copied | MIT OR Apache-2.0 | Ukrainian interface catalog; spelling checked with external VESUM and ULIF dictionaries, neither bundled |
| `crates/ui-egui/src/i18n/et.tsv` | @henno with Codex | Original translation from the English interface labels in this repository; no other product localisation copied | MIT OR Apache-2.0 | Estonian interface catalog |
| `crates/ui-egui/src/i18n/pl.tsv` | Konrad Witkowski with Claude (AI agent) | Original translation from the English interface labels in this repository; no other product localisation copied | MIT OR Apache-2.0 | Polish interface catalog; not yet reviewed by a second native speaker |
| `crates/ui-egui/src/i18n/pt-br.tsv` | @edurbs with ZCode | Original translation from the English interface labels in this repository; no other product localisation copied | MIT OR Apache-2.0 | Brazilian Portuguese interface catalog; spelling checked with the external pt_BR Hunspell dictionary, not bundled |
| `crates/ui-egui/src/i18n/cs.tsv` | @DanielKnourek with Antigravity for VS Code | Original translation from the English interface labels in this repository; no other product localisation copied | MIT OR Apache-2.0 | Czech interface catalog; review suggestions by @Losminek |
| `crates/ui-egui/src/i18n/de.tsv` | @arekown with Kimi | Original translation from the English interface labels in this repository; no other product localisation copied | MIT OR Apache-2.0 | German interface catalog |
| `crates/ui-egui/src/i18n/ru.tsv` | Dmitrii Khlapov with Claude | Original translation from the English interface labels in this repository; no other product localisation copied | MIT OR Apache-2.0 | Russian interface catalog; reviewed by a native speaker |
| `crates/ui-egui/src/i18n/tr.tsv` | @PbyLoyth with Codex and Claude Code | Original translation from the English interface labels in this repository; no other product localisation copied | MIT OR Apache-2.0 | Turkish interface catalog |
| `crates/ui-egui/src/i18n/bg.tsv` | Dimitar Klaturov (@bulgariamitko) with Claude Code | Original translation from the English interface labels in this repository; no other product localisation or other catalog used | MIT OR Apache-2.0 | Bulgarian interface catalog |
| `crates/ui-egui/src/i18n/hu.tsv` | @Skaywalker | Original translation from the English interface labels in this repository; no other product localisation copied | MIT OR Apache-2.0 | Hungarian interface catalog |
| `crates/ui-egui/src/i18n/fr.tsv` | @pechnikov2026-star | Original translation from the English interface labels in this repository; no other product localisation copied | MIT OR Apache-2.0 | French interface catalog |


## Pupster branding replacements, 14 October 2026

Original product marks were removed. All below are Pupster assets, based on the existing Pupster website wordmark (Geist outlines, white/cyan/pink). Code and original contributor notices retain their licences.

| Path | Author | Source | Rights |
|---|---|---|---|
| `assets/app-icon/pupster-writer.icns` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/pupster-writer-macos-512.png` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/pupster-writer-1024.png` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/pupster-writer.ico` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/pupster-writer.svg` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/hicolor/16x16/apps/co.nz.pupster.writer.png` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/hicolor/32x32/apps/co.nz.pupster.writer.png` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/hicolor/64x64/apps/co.nz.pupster.writer.png` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/hicolor/24x24/apps/co.nz.pupster.writer.png` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/hicolor/512x512/apps/co.nz.pupster.writer.png` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/hicolor/scalable/apps/co.nz.pupster.writer.svg` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/hicolor/256x256/apps/co.nz.pupster.writer.png` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/hicolor/128x128/apps/co.nz.pupster.writer.png` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/hicolor/48x48/apps/co.nz.pupster.writer.png` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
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
| `assets/app-icon/pupster-writer.icns` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/pupster-writer-macos-512.png` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/pupster-writer-1024.png` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/pupster-writer.ico` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/pupster-writer.svg` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/hicolor/16x16/apps/co.nz.pupster.writer.png` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/hicolor/32x32/apps/co.nz.pupster.writer.png` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/hicolor/64x64/apps/co.nz.pupster.writer.png` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/hicolor/24x24/apps/co.nz.pupster.writer.png` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/hicolor/512x512/apps/co.nz.pupster.writer.png` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/hicolor/scalable/apps/co.nz.pupster.writer.svg` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/hicolor/256x256/apps/co.nz.pupster.writer.png` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/hicolor/128x128/apps/co.nz.pupster.writer.png` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
| `assets/app-icon/hicolor/48x48/apps/co.nz.pupster.writer.png` | Pupster | https://www.pupster.co.nz/ | Authorised Pupster brand asset |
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
