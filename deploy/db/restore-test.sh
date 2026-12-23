#!/usr/bin/env bash
# Test de restauration : recharge une sauvegarde dans une base jetable et compte les lignes.
# N'écrit jamais dans sport_suivi. À lancer par un compte sudo (pas par sportapp) :
#   deploy/db/restore-test.sh [fichier.dump]
# Le fichier est lu par le compte appelant (sudo) et envoyé à pg_restore sur l'entrée standard :
# le dossier de sauvegarde est en 700 pour sportapp, postgres n'y a pas accès.
set -euo pipefail
DIR="${BACKUP_DIR:-/var/backups/sport-suivi}"
file="${1:-$(sudo ls -1t "$DIR"/sport_suivi-*.dump | head -1)}"
tmp="sport_suivi_restore_test"
pg() { (cd / && sudo -u postgres psql -qAt "$@"); }   # connexion locale (socket), sans mot de passe
trap 'pg -c "DROP DATABASE IF EXISTS $tmp"' EXIT
pg -c "DROP DATABASE IF EXISTS $tmp" -c "CREATE DATABASE $tmp"
sudo cat "$file" | (cd / && sudo -u postgres pg_restore --no-owner --dbname="$tmp")
echo "users=$(pg -d "$tmp" -c 'SELECT count(*) FROM users')"
echo "exercises=$(pg -d "$tmp" -c 'SELECT count(*) FROM exercises')"
echo "Restauration OK depuis $file"
