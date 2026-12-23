#!/usr/bin/env bash
# Test de restauration : recharge une sauvegarde dans une base jetable DU MÊME conteneur sport-suivi-db,
# compte les lignes, puis la supprime. sport_suivi et les autres bases de la VM ne sont jamais touchées.
#   sudo bash deploy/db/restore-test.sh [fichier.dump]
set -euo pipefail
DIR="${BACKUP_DIR:-/var/backups/sport-suivi}"
file="${1:-$(ls -1t "$DIR"/sport_suivi-*.dump | head -1)}"
tmp=sport_suivi_restore_test
psql_in() { docker exec -i sport-suivi-db sh -c 'psql -U "$POSTGRES_USER" -qAt "$@"' sh "$@"; }
trap 'psql_in -d postgres -c "DROP DATABASE IF EXISTS $tmp" >/dev/null' EXIT
psql_in -d postgres -c "DROP DATABASE IF EXISTS $tmp" -c "CREATE DATABASE $tmp" >/dev/null
docker exec -i sport-suivi-db sh -c "pg_restore -U \"\$POSTGRES_USER\" --no-owner --dbname=$tmp" < "$file"
echo "users=$(psql_in -d "$tmp" -c 'SELECT count(*) FROM users')"
echo "exercises=$(psql_in -d "$tmp" -c 'SELECT count(*) FROM exercises')"
echo "Restauration OK depuis $file"
