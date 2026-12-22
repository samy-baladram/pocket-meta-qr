#!/bin/bash
# The hidden test page /battles-preview/ (Dec 23, 2026). Run by site.yml after page.mjs; a failure is only a warning there.
#   bash preview/battles/build.sh <public dir>
# Not linked, noindex, not in the sitemap. The C1 Limited Battle is always on there (LB_TEST), for the owner's test.
set -euo pipefail
PUB=${1:-public}
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
OUT="$PUB/battles-preview"
python preview/battles/patch.py site/index.html "$T/src.html"
mkdir -p "$T/p"
node pipeline/page.mjs "$T/src.html" "$T/p/index.html" --no-routes --lang en --data site --prev cache/app-battles-preview > /dev/null
mkdir -p "$OUT"
cp "$T/p"/app.* "$PUB/"   # <base href="/">: the page loads them from the site root
HEAD="$(tr '\n' ' ' < preview/head.html)" node -e '
const f = require("fs"); f.writeFileSync(process.argv[2], f.readFileSync(process.argv[1], "utf8").replace("<head>", () => "<head>" + process.env.HEAD));' "$T/p/index.html" "$OUT/index.html"
cp preview/battles/battles.json "$OUT/"
python preview/battles/images.py "$PUB" || echo "::warning title=Battles preview::some card images are missing"
echo "battles preview: $OUT"
