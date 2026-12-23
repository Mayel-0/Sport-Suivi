#!/usr/bin/env bash
# Sauvegarde quotidienne de sport_suivi, conservée 14 jours. Cron : voir deploy/README.md.
set -euo pipefail
DIR="${BACKUP_DIR:-/var/backups/sport-suivi}"
KEEP_DAYS="${KEEP_DAYS:-14}"
umask 077
mkdir -p "$DIR"
file="$DIR/sport_suivi-$(date +%F-%H%M).dump"
pg_dump --format=custom --file="$file.part" "${BACKUP_DB_URL:?BACKUP_DB_URL manquant}"
mv "$file.part" "$file"
pg_restore --list "$file" > /dev/null   # fichier lisible, sinon échec
find "$DIR" -name 'sport_suivi-*.dump' -mtime +"$KEEP_DAYS" -delete
echo "OK $file"
