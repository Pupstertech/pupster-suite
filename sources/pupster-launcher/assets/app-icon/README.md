# Pupster Launcher app icon

The app icon is the **Pupster "A" mark in blue** (pupster.co.nz's favicon), exactly as supplied in
[`docs/brand/pupster-mark.svg`](../../docs/brand/pupster-mark.svg). Every file in this
directory is rendered from it by `packaging/icons.sh`.

**These files are an Pupster trademark. They are not open source and not covered by Pupster
Launcher's MIT or Apache-2.0 license.** Their terms are in
[`docs/brand/LICENSE-brand.txt`](../../docs/brand/LICENSE-brand.txt): use them only as part of
Pupster Launcher, never redraw, recolor or crop them, and remove them from forks and modified
versions.

## Files

- `pupster-launcher.svg`: a copy of `docs/brand/pupster-mark.svg`; also the hicolor scalable icon.
- `pupster-launcher-1024.png`: 1024 px render, with extra transparent margin for Apple's icon grid.
- `pupster-launcher.icns`: macOS bundle icon (`CFBundleIconFile`).
- `pupster-launcher.ico`: Windows icon, 16–256 px, embedded in the `.exe` by
  `apps/pupster-launcher/build.rs` and used by the MSI.
- `hicolor/<size>/apps/co.nz.pupster.launcher.png` (16–512) and
  `hicolor/scalable/apps/co.nz.pupster.launcher.svg`: Linux icon theme.
- The tray / menu-bar icon is the same mark, rendered into `docs/brand/pupster-mark-black-44.png`
  (macOS template, 22 pt @2x) and `docs/brand/pupster-mark-64.png` (blue; Windows, Linux, FreeBSD).

## Regenerate

Run `packaging/icons.sh` on any OS. It needs `resvg`; the `.ico` and `.icns` are packed by
`cargo xtask ico`. Never edit these files by hand: change the source only if the Pupster Team
supplies a new mark in `docs/brand/`.
