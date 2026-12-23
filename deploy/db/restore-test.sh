#!/usr/bin/env bash
# Test de restauration : recharge la dernière sauvegarde dans une base jetable et compte les lignes.
# N'écrit jamais dans sport_suivi. Usage : restore-test.sh [fichier.dump]
set -euo pipefail
DIR="${BACKUP_DIR:-/var/backups/sport-suivi}"
file="${1:-$(ls -1t "$DIR"/sport_suivi-*.dump | head -1)}"
tmp="sport_suivi_restore_test"
admin="${ADMIN_DB_URL:?ADMIN_DB_URL manquant (connexion superutilisateur, base postgres)}"
trap 'psql "$admin" -qc "DROP DATABASE IF EXISTS $tmp"' EXIT
psql "$admin" -qc "DROP DATABASE IF EXISTS $tmp" -c "CREATE DATABASE $tmp"
pg_restore --no-owner --dbname="${admin%/*}/$tmp" "$file"
psql "${admin%/*}/$tmp" -tAc "SELECT 'users=' || count(*) FROM users"
psql "${admin%/*}/$tmp" -tAc "SELECT 'exercises=' || count(*) FROM exercises"
echo "Restauration OK depuis $file"
