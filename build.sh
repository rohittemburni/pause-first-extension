#!/bin/bash
# Builds the Chrome Web Store upload: store/pause-first-<version>.zip
# Contains only the files the extension needs at runtime.
set -euo pipefail
cd "$(dirname "$0")"
VERSION=$(python3 -c 'import json; print(json.load(open("manifest.json"))["version"])')
OUT="store/pause-first-$VERSION.zip"
rm -f "$OUT"
zip -q -X "$OUT" manifest.json background.js content.js lib.js \
  popup.html popup.js options.html options.js styles.css \
  icons/icon16.png icons/icon32.png icons/icon48.png icons/icon128.png
echo "Built $OUT"
unzip -l "$OUT"
