#!/usr/bin/env bash
# Builds the dev zip: the release zip plus the in-game dev tools, for test rounds only.
#   <mod-id>-dev-<tag>.zip
#     ProjectPBZ/PBZModLoader/watch-log.ps1   from the dev tools zip (scripts/fetch-dev-tools.cjs)
#     ProjectPBZ/PBZModLoader/mods/...          exactly the release zip's files
# The release zip itself is not changed. Never publish the dev zip as a release.
#
# Usage: scripts/package-dev.sh <release-zip> <tools-zip> <output-zip>
# Run from the repository root. Used by .github/workflows/ci.yml.
set -euo pipefail

RELEASE_ZIP="$1"
TOOLS_ZIP="$2"
OUT_ZIP="$3"
STAGE="$(mktemp -d)"
trap 'rm -rf "$STAGE"' EXIT

# The tools zip may only add files next to loader.log, never in mods/.
TOOLS_LISTING="$(unzip -Z1 "$TOOLS_ZIP")"
while IFS= read -r entry; do
    case "$entry" in
        ProjectPBZ/ | ProjectPBZ/PBZModLoader/) ;;
        ProjectPBZ/PBZModLoader/mods/*) echo "error: tools zip has $entry inside mods/" >&2; exit 1 ;;
        ProjectPBZ/PBZModLoader/*/*) echo "error: tools zip has an unexpected folder: $entry" >&2; exit 1 ;;
        ProjectPBZ/PBZModLoader/?*) ;;
        *) echo "error: tools zip has $entry outside ProjectPBZ/PBZModLoader/" >&2; exit 1 ;;
    esac
done <<<"$TOOLS_LISTING"

unzip -q "$RELEASE_ZIP" -d "$STAGE"
unzip -q -n "$TOOLS_ZIP" -d "$STAGE"
OUT_ABS="$(cd "$(dirname "$OUT_ZIP")" && pwd)/$(basename "$OUT_ZIP")"
rm -f "$OUT_ABS"
(cd "$STAGE" && find ProjectPBZ | LC_ALL=C sort | zip -q "$OUT_ABS" -@)

# The dev zip must hold every release file unchanged, plus the tools and nothing else.
RELEASE_FILES="$(unzip -Z1 "$RELEASE_ZIP" | grep -v '/$' | LC_ALL=C sort)"
TOOL_FILES="$(grep -v '/$' <<<"$TOOLS_LISTING" | LC_ALL=C sort)"
DEV_FILES="$(unzip -Z1 "$OUT_ABS" | grep -v '/$' | LC_ALL=C sort)"
EXPECTED="$(printf '%s\n%s\n' "$RELEASE_FILES" "$TOOL_FILES" | LC_ALL=C sort)"
if [ "$DEV_FILES" != "$EXPECTED" ]; then
    echo "error: dev zip listing differs from release + tools:" >&2
    diff <(echo "$EXPECTED") <(echo "$DEV_FILES") >&2 || true
    exit 1
fi
CHECK="$(mktemp -d)"
unzip -q "$OUT_ABS" -d "$CHECK"
(cd "$CHECK/ProjectPBZ/PBZModLoader/mods" && sha256sum --quiet -c SHA256SUMS) || { rm -rf "$CHECK"; echo "error: mod files changed in the dev zip" >&2; exit 1; }
rm -rf "$CHECK"

echo "$DEV_FILES"
echo "packaged $OUT_ABS"
