# Pupster Effects app icon

**Creature:** a unicorn, as an engraved head-and-shoulders bust looking out of the tile.

**Style:** an ink engraving portrait in the Pupster Suite' owl-template framing (the Pupster Film owl):
full-bleed colour field, tight head-and-shoulders crop, the body running off the bottom and right edges.

**Tile:** 512 × 512 viewBox, rounded square `rx=112`, clipped; no border or roundel.

**Palette** (exactly three colours):

| Colour | Hex | Used for |
|---|---|---|
| App colour (Pupster Effects pink) | `#e0368f` | the full-bleed field |
| Paper | `#efe9dc` | the figure |
| Ink | `#0b0b0c` | line work and contour |

**Provenance:** the project owner drew it in Pupster (a 2880 px engraving-style image, kept in
pupsterrules at `assets/app-icons/pupster-effects/source.png`). It was vectorised with pupsterrules
`assets/logo-options/_tools/vectorize_tile.py`, which keys out the field and traces the ink with potrace.
Licence: see [LICENSE.txt](LICENSE.txt) (MIT OR Apache-2.0, like the repo).

## Files

| File | What |
|---|---|
| `pupster-effects.svg` | master vector, traced at 2048 px (canonical) |
| `pupster-effects-small.svg` | lighter vector (~350 KB), traced at 1024 px; also the web favicon |
| `pupster-effects-1024.png` | 1024 px render |
| `pupster-effects-macos-512.png` | runtime Dock icon on macOS, on Apple's 824/1024 grid |
| `pupster-effects.icns` | macOS icon (Apple grid) |
| `pupster-effects.ico` | Windows icon, 16–256 px; embedded in `pupster-effects.exe` by `apps/pupster-effects/build.rs` |
| `hicolor/<n>x<n>/apps/co.nz.pupster.effects.png` | Linux icon theme, 16–512 px; the 256 px one is the runtime icon on Windows and Linux |
| `hicolor/scalable/apps/co.nz.pupster.effects.svg` | Linux scalable icon |

App ID: `co.nz.pupster.effects` (Wayland app ID, `packaging/linux/co.nz.pupster.effects.desktop`).

## Regenerate

Copy a new `icon-master.svg` / `icon.svg` from pupsterrules `assets/app-icons/pupster-effects/` over
`pupster-effects.svg` / `pupster-effects-small.svg`, then run `packaging/icons.sh` (needs `resvg`; `iconutil`
on macOS for the `.icns`). Copy `pupster-effects-small.svg` to `apps/pupster-effects-web/web/favicon.svg` too.
