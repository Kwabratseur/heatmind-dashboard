#!/usr/bin/env bash
# Rebuilds www/house/diorama_3d.js: three.js (MIT) and the Figtree font (SIL OFL 1.1), compressed, so the
# Diorama page works without internet and heatmind-dashboard.js stays one file. Only needed to update three.js:
# the result is committed, the normal build (tools/build.py) just embeds it.   Needs node + npm.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"; out="$here/../../www/house/diorama_3d.js"; tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT
cp "$here/entry.js" "$tmp/"; cd "$tmp"; npm init -y >/dev/null
npm i esbuild@0.24.2 three@0.170.0 @fontsource-variable/figtree@5.2.10 >/dev/null
npx esbuild entry.js --bundle --minify --format=iife --global-name=HM_THREE --target=es2020 --legal-comments=none --outfile=three.js
node -e '
const fs=require("fs"),z=require("zlib");
const js=z.gzipSync(fs.readFileSync("three.js"),{level:9}).toString("base64");
const f=fs.readFileSync("node_modules/@fontsource-variable/figtree/files/figtree-latin-wght-normal.woff2").toString("base64");
fs.writeFileSync(process.argv[1],"// Built by tools/diorama_vendor/build.sh. three.js 0.170.0, (c) 2010-2024 three.js authors, MIT licence (https://threejs.org).\n// Figtree, (c) 2022 The Figtree Project Authors, SIL Open Font License 1.1 (https://github.com/erikdkennedy/figtree).\nwindow.HM_3D={js:\""+js+"\",font:\""+f+"\"};\n");
' "$out"
ls -la "$out"
