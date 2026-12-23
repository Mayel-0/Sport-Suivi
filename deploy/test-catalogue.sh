#!/usr/bin/env bash
# Essaie les cas de réimport du catalogue (deploy/catalogue.sh), sans VM ni Docker : l'import est
# remplacé par une fausse commande qui compte ses appels. Après `npm run build` :
#   bash deploy/test-catalogue.sh
set -euo pipefail
cd "$(dirname "$0")/.."
. deploy/catalogue.sh

work=$(mktemp -d); trap 'rm -rf "$work"' EXIT
mkdir -p "$work/app/back/dist"
cp -R back/dist/catalog back/dist/cli "$work/app/back/dist/"
calls="$work/appels"; : > "$calls"
import_ok() { echo ok >> "$calls"; }
import_ko() { echo ko >> "$calls"; return 1; }
n() { wc -l < "$calls" | tr -d ' '; }
fail() { echo "✗ $*" >&2; exit 1; }
voulue=$(catalogue_empreinte "$work/app")

# 1. Première installation : importe et note l'empreinte.
catalogue_importer "$work" import_ok >/dev/null
[ "$(n)" = 1 ] && [ "$(cat "$work/.catalogue-importe")" = "$voulue" ] || fail "1. première installation"
echo "✓ 1. première installation : importé, empreinte notée"

# 2. Relance sans changement : pas de réimport.
catalogue_importer "$work" import_ok >/dev/null
[ "$(n)" = 1 ] || fail "2. relance sans changement"
echo "✓ 2. relance sans changement : rien réimporté"

# 3. Ancien fichier vide, puis catalogue modifié (muscles revus) : réimport à chaque fois.
: > "$work/.catalogue-importe"
catalogue_importer "$work" import_ok >/dev/null
[ "$(n)" = 2 ] || fail "3a. ancien fichier vide"
echo "// revue modifiée" >> "$work/app/back/dist/catalog/muscles-revus.js"
voulue=$(catalogue_empreinte "$work/app")
catalogue_importer "$work" import_ok >/dev/null
[ "$(n)" = 3 ] && [ "$(cat "$work/.catalogue-importe")" = "$voulue" ] || fail "3b. catalogue modifié"
echo "✓ 3. ancien fichier vide et catalogue modifié : réimporté"

# 4. Import raté : l'installation continue, l'empreinte n'est pas notée, le passage suivant réessaie.
echo "// encore" >> "$work/app/back/dist/catalog/names-fr.js"
avant=$(cat "$work/.catalogue-importe")
message=$(catalogue_importer "$work" import_ko 2>&1) || fail "4. un import raté ne doit pas arrêter l'installation"
[[ "$message" == *"ancien catalogue"* ]] && [ "$(cat "$work/.catalogue-importe")" = "$avant" ] || fail "4. import raté"
catalogue_importer "$work" import_ok >/dev/null
[ "$(n)" = 5 ] && [ "$(cat "$work/.catalogue-importe")" = "$(catalogue_empreinte "$work/app")" ] || fail "4. nouvel essai"
echo "✓ 4. import raté : continue avec l'ancien catalogue, le dit, réessaie au passage suivant"
