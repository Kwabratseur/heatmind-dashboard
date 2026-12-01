#!/usr/bin/env bash
# tools/release.sh <version>   — bijv:  bash tools/release.sh 1.0.2
#
# HACS version-mechanisme (frontend repo, geen manifest):
#   - "beschikbare versie" = de laatste GitHub RELEASE (tag vX.Y.Z)
#   - "geïnstalleerde versie" wordt vergeleken met die release
# Dus een release is ALWAYS: git tag -a vX.Y.Z + push; release.yml maakt er de GitHub-release van.
#
# Stappen dit script: commit (optioneel) -> push main -> annotated tag v<version> -> push tag.
# Daarna toont HACS -> heatmind-dashboard -> Update als v<version>.
set -euo pipefail
V="${1:?usage: bash tools/release.sh <version, bijv 1.0.2>}"
cd "$(dirname "$0")/.."
case "$V" in v*) V="${V#v}";; esac
git push origin main   # push branch FIRST, then tag the pushed HEAD
git -c tag.gpgsign=false -c user.name="Kwabratseur" -c user.email="Kwabratseur@users.noreply.github.com" tag -a "v$V" -m "HeatMind Dashboard v$V"
git push origin "v$V"
echo "OK: tag v$V gepusht — release.yml maakt nu de GitHub-release; HACS toont v$V na Update."
