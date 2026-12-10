#!/usr/bin/env bash
# Packages a built mod (dist/<mod-id>/) into the release zip, in the UEMM layout:
#   <mod-id>-<tag>.zip
#     ProjectPBZ/PBZModLoader/mods/
#       <mod-id>/      main.js and its modules (only what the loader should load)
#       README.md      this repository's README
#       SHA256SUMS     hashes of README.md and of every file in <mod-id>/
# README.md and SHA256SUMS sit next to the mod folder, not in it, so the loader never sees them.
# and writes SHA256SUMS next to the zip with the zip's own hash (a zip can't hold its own hash).
#
# Usage: scripts/package-release.sh <mod-id> <tag> [output-dir]
# Run from the repository root after `npm run build`. Used by .github/workflows/release.yml.
set -euo pipefail

MOD_ID="$1"
TAG="$2"
OUT="${3:-.}"
ZIP="$MOD_ID-$TAG.zip"
STAGE="$(mktemp -d)"
MODS_DIR="$STAGE/ProjectPBZ/PBZModLoader/mods"
MOD_DIR="$MODS_DIR/$MOD_ID"

test -f "dist/$MOD_ID/main.js" || { echo "error: dist/$MOD_ID/main.js not found; run npm run build" >&2; exit 1; }
mkdir -p "$MOD_DIR" "$OUT"
cp -r "dist/$MOD_ID/." "$MOD_DIR/"
cp README.md "$MODS_DIR/README.md"

# Hashes of the README and the mod files (paths relative to mods/), checked right away.
(
    cd "$MODS_DIR"
    { echo README.md; find "$MOD_ID" -type f | LC_ALL=C sort; } | xargs sha256sum -- > SHA256SUMS
    sha256sum --quiet -c SHA256SUMS
)

OUT_ABS="$(cd "$OUT" && pwd)"
rm -f "$OUT_ABS/$ZIP"
(cd "$STAGE" && zip -qr "$OUT_ABS/$ZIP" ProjectPBZ)
rm -rf "$STAGE"

LISTING="$(unzip -Z1 "$OUT_ABS/$ZIP")"
for file in "$MOD_ID/main.js" README.md SHA256SUMS; do
    grep -qx "ProjectPBZ/PBZModLoader/mods/$file" <<<"$LISTING" || { echo "error: $file missing from $ZIP" >&2; exit 1; }
done
for file in README.md SHA256SUMS; do
    if grep -qx "ProjectPBZ/PBZModLoader/mods/$MOD_ID/$file" <<<"$LISTING"; then
        echo "error: $file must not be inside the mod folder" >&2; exit 1
    fi
done

# A release holds only the mod (and its README and SHA256SUMS) under mods/: dev tools such as
# watch-log.ps1 go only into the dev zip (scripts/package-dev.sh).
OUTSIDE="$(grep -vxE 'ProjectPBZ/|ProjectPBZ/PBZModLoader/|ProjectPBZ/PBZModLoader/mods/.*' <<<"$LISTING" || true)"
if [ -n "$OUTSIDE" ]; then
    echo "error: files outside ProjectPBZ/PBZModLoader/mods/ in $ZIP:" >&2; echo "$OUTSIDE" >&2; exit 1
fi

# Hash of the zip itself, published as a separate release asset.
(cd "$OUT_ABS" && sha256sum -- "$ZIP" > SHA256SUMS && sha256sum --quiet -c SHA256SUMS)

echo "$LISTING"
echo "packaged $OUT_ABS/$ZIP"
cat "$OUT_ABS/SHA256SUMS"
