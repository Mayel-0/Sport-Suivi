#!/usr/bin/env bash
# À lancer sur le Mac, depuis n'importe où dans le dépôt : construit front et back et fait l'archive à envoyer sur la VM.
#   bash deploy/paquet.sh        ->  paquet/sport-suivi-<commit>.tar.gz
set -euo pipefail
cd "$(dirname "$0")/.."
git diff --quiet HEAD -- || echo "⚠ modifications non commitées : le paquet ne correspond pas au commit affiché" >&2
npm ci --silent
npm run check:csp
npm run build
for f in front/dist/index.html back/dist/index.js back/drizzle; do
  [ -e "$f" ] || { echo "manquant après build : $f" >&2; exit 1; }
done
mkdir -p paquet
archive="paquet/sport-suivi-$(git rev-parse --short HEAD).tar.gz"
# COPYFILE_DISABLE : pas de fichiers ._* de macOS dans l'archive.
COPYFILE_DISABLE=1 tar -czf "$archive" \
  package.json package-lock.json front/package.json back/package.json \
  front/dist back/dist back/drizzle deploy
tar -tzf "$archive" | grep -qE '(^|/)(\.env|node_modules)(/|$)' && { echo "secret ou node_modules dans l'archive" >&2; rm "$archive"; exit 1; }
echo "Archive : $archive ($(du -h "$archive" | cut -f1))"
shasum -a 256 "$archive"
