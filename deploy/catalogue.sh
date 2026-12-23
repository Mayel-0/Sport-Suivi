# Import du catalogue d'exercices, sourcé par installer.sh (testé par deploy/test-catalogue.sh).
# Le catalogue est réimporté quand son contenu change : l'empreinte du catalogue livré (version
# figée de free-exercise-db + traductions, muscles revus, poids du corps, règles d'import, tous
# compilés dans back/dist) est comparée à celle notée dans $BASE/.catalogue-importe.

# Empreinte du catalogue d'un paquet installé. $1 : dossier de l'application.
catalogue_empreinte() {
  local dist="$1/back/dist"
  local files=("$dist"/catalog/*.js "$dist/cli/import-exercises.js")
  local f
  for f in "${files[@]}"; do [ -f "$f" ] || { echo "fichier du catalogue absent : $f" >&2; return 1; }; done
  if command -v sha256sum >/dev/null 2>&1; then cat "${files[@]}" | sha256sum | cut -d' ' -f1
  else cat "${files[@]}" | shasum -a 256 | cut -d' ' -f1; fi
}

# $1 : dossier de base (contient .catalogue-importe et app/) ; la suite : commande qui importe.
# Import raté (GitHub injoignable…) : l'installation continue avec l'ancien catalogue, l'empreinte
# n'est pas notée, le prochain passage réessaie. Ne renvoie une erreur que sans empreinte possible.
catalogue_importer() {
  local base="$1"; shift
  local marque="$base/.catalogue-importe" voulue notee
  voulue=$(catalogue_empreinte "$base/app") || return 1
  # Ancien fichier vide (installations d'avant l'empreinte) : compte comme à refaire.
  notee=$(cat "$marque" 2>/dev/null || true)
  if [ "$notee" = "$voulue" ]; then
    echo "catalogue déjà à jour, pas de réimport"
    return 0
  fi
  if "$@"; then
    printf '%s\n' "$voulue" > "$marque"
    echo "catalogue importé (empreinte notée)"
  else
    printf '⚠ Import du catalogue raté : l’API garde l’ancien catalogue. Le prochain passage du script réessaiera.\n' >&2
  fi
}
