#!/usr/bin/env bash
# Re-takes the four screenshots: serves game/, captures the shot pages with Chrome,
# compresses each PNG under the 256 KiB limit and copies them to screenshots/.
# Usage: node serve.ts --port 8317 & then tools/make-screenshots.sh [origin]
set -euo pipefail
cd "$(dirname "$0")/.."
origin="${1:-http://localhost:8317}"

node tools/validate.mjs
cp out/validator-report.json game/validator-report.json
node tools/capture.mjs "$origin" out/shots
python tools/compress_shots.py out/shots

mkdir -p screenshots
cp out/shots/shot-cover.png screenshots/1-cover.png
cp out/shots/shot-tools.png screenshots/2-tools-hint.png
cp out/shots/shot-atlas.png screenshots/3-scene-atlas.png
cp out/shots/shot-finale.png screenshots/4-finale-validator.png
ls -la screenshots
