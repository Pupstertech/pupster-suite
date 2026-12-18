#!/bin/bash
set -e
PUPSTER_HQ_DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$PUPSTER_HQ_DIR"
if [ -x "$PUPSTER_HQ_DIR/runtime/bin/node" ]; then
  exec "$PUPSTER_HQ_DIR/runtime/bin/node" scripts/launch.mjs
elif [ -x "$PUPSTER_HQ_DIR/runtime/node" ]; then
  exec "$PUPSTER_HQ_DIR/runtime/node" scripts/launch.mjs
elif command -v node >/dev/null 2>&1; then
  exec node scripts/launch.mjs
else
  echo "Pupster HQ needs Node.js 22.13 or newer, or a bundled launcher runtime."
  echo "Install the suitable Node.js LTS release from https://nodejs.org/ then try again."
  read -r -p "Press Enter to close."
  exit 1
fi
