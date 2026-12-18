# Pupster Vector app icon

**Creature:** a regal engraved dragon, Pupster Vector's mascot.

**Style:** an engraving-style portrait in the Pupster Suite owl template (the Pupster Film owl): a tight
head-and-shoulders portrait on a full-bleed field, no frame or roundel, with the body running off the tile.

**Palette** (exactly three colours):

| Colour | Hex | Used for |
|---|---|---|
| Ink | `#0b0b0c` | line work and contour |
| Paper | `#efe9dc` | the figure |
| Pupster Vector colour | `#e8573f` | the full-bleed field |

**Tile:** `viewBox="0 0 512 512"`, a rounded square with `rx=112`, clipped. The macOS files add Apple's
transparent margin (tile = 824/1024 of the canvas); Windows and Linux use the tile edge to edge.

**Provenance:** the owner's original Pupster drawing (2880 px, keyed to the palette), vectorised with
pupsterrules `assets/logo-options/_tools/vectorize_tile.py`. The drawing is kept in pupsterrules at
`pupsterrules/assets/app-icons/pupster-vector/source.png`, not here. `pupster-vector.svg` is the canonical
artwork. Licence: see `LICENSE.txt`.

## Files

| File | What | Used by |
|---|---|---|
| `pupster-vector.svg` | master vector (traced at 2048 px, about 700 KB) | source for everything below |
| `pupster-vector-small.svg` | lighter vector (traced at 1024 px, about 370 KB) | `hicolor/scalable` |
| `pupster-vector-1024.png` | full tile, 1024 px | docs, store listings |
| `pupster-vector-macos-512.png` | tile with Apple margin, 512 px | runtime Dock icon (`apps/pupster-vector/src/main.rs`) |
| `pupster-vector.icns` | macOS icon set, 16 to 1024 px | `cargo xtask bundle` (`CFBundleIconFile`) |
| `pupster-vector.ico` | Windows icon, 16 to 256 px | `apps/pupster-vector/build.rs` (embedded in the `.exe`) |
| `hicolor/<size>/apps/co.nz.pupster.vector.png` | Linux theme icons, 16 to 512 px; the 256 one is also the runtime icon on Windows and Linux, the 128 one the brand mark in the app bar and About box (`crates/ui-egui/src/brand.rs`) | `packaging/linux/co.nz.pupster.vector.desktop` |
| `hicolor/scalable/apps/co.nz.pupster.vector.svg` | Linux scalable icon | as above |

## How it reaches each OS

- **macOS:** the app sets the Dock / app-switcher icon at runtime (`ViewportBuilder::with_icon`); the
  `.app` from `cargo xtask bundle` carries `pupster-vector.icns`.
- **Windows:** `build.rs` embeds `pupster-vector.ico` and VERSIONINFO with `winresource` (taskbar, Start
  menu, Explorer, Alt-Tab); the runtime icon covers the title bar.
- **Linux:** install `packaging/linux/co.nz.pupster.vector.desktop` to `share/applications/` and
  `hicolor/` to `share/icons/`. The app sets its Wayland app ID / X11 class to
  `co.nz.pupster.vector`, so the dock matches the window to the launcher.

## Regenerate

Edit or replace `pupster-vector.svg` (and `pupster-vector-small.svg`), then run `packaging/icons.sh`
(needs `resvg`; `iconutil` on macOS for the `.icns`). It writes every PNG, the `.ico` (via
`cargo xtask ico`) and the `.icns`.
