#!/bin/bash
# Double-click after installing the prerequisites described in START-HERE.md.
set -euo pipefail
cd "$(dirname "$0")"
export PATH="$HOME/.cargo/bin:$PATH"
python3 build.py "$@"
