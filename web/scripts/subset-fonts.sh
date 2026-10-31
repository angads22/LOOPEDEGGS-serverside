#!/usr/bin/env bash
# Makes the two small font files in src/assets/fonts from fontsource's Latin files: only
# the characters the site uses (SITE_CHARS, kept in step with src/index.css), so a first
# visit downloads about 43 KB less. JetBrains Mono also drops its code ligatures (calt),
# which UI labels don't use. Any other character falls back to fontsource's full files.
# Needs fontTools with brotli:  pip install fonttools brotli
# Run from web/:  bash scripts/subset-fonts.sh
set -euo pipefail
SITE_CHARS="U+0000-007E,U+00A0,U+00A9,U+00B0,U+00B7,U+00D7,U+2013,U+2014,U+2018,U+2019,U+201C,U+201D,U+2022,U+2026,U+2212"
FS=node_modules/@fontsource-variable
pyftsubset "$FS/ibm-plex-sans/files/ibm-plex-sans-latin-wght-normal.woff2" --unicodes="$SITE_CHARS" \
  --layout-features+=tnum --flavor=woff2 --output-file=src/assets/fonts/ibm-plex-sans-site.woff2
pyftsubset "$FS/jetbrains-mono/files/jetbrains-mono-latin-wght-normal.woff2" --unicodes="$SITE_CHARS" \
  --layout-features+=tnum,zero --layout-features-=calt --flavor=woff2 --output-file=src/assets/fonts/jetbrains-mono-site.woff2
ls -l src/assets/fonts
