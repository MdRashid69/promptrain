#!/usr/bin/env bash
# Builds the zip to upload to the Chrome Web Store: dist/promptrain-<version>.zip
set -euo pipefail
cd "$(dirname "$0")"
VERSION=$(python3 -c "import json;print(json.load(open('extension/manifest.json'))['version'])")
mkdir -p dist
OUT="dist/promptrain-${VERSION}.zip"
rm -f "$OUT"
(cd extension && zip -qr "../$OUT" . -x "*.DS_Store" -x "__MACOSX/*")
echo "Built $OUT"
