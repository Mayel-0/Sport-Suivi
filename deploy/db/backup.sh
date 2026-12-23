#!/usr/bin/env bash
# Sauvegarde de sport_suivi depuis le conteneur (aucune autre base), gardée 14 jours.
# Lancée chaque nuit par /etc/cron.d/sport-suivi-backup (installer.sh), en root.
set -euo pipefail
DIR="${BACKUP_DIR:-/var/backups/sport-suivi}"
KEEP_DAYS="${KEEP_DAYS:-14}"
CONTAINER=sport-suivi-db
umask 077
mkdir -p "$DIR"
file="$DIR/sport_suivi-$(date +%F-%H%M).dump"
docker exec "$CONTAINER" sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --format=custom' > "$file.part"
docker exec -i "$CONTAINER" pg_restore --list < "$file.part" > /dev/null   # fichier lisible, sinon échec
mv "$file.part" "$file"
find "$DIR" -name 'sport_suivi-*.dump' -mtime +"$KEEP_DAYS" -delete
echo "OK $file"
