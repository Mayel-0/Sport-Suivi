#!/usr/bin/env bash
# Retire Sport-Suivi de la VM SANS effacer la base : conteneurs arrêtés et supprimés, site Nginx, tâche cron.
# Gardés : volume de la base (sport_suivi_pgdata), sauvegardes, secrets, certificat, front, /opt/sport-suivi.
# Ne touche pas aux autres conteneurs, sites, bases ni au pare-feu.
#   sudo bash /opt/sport-suivi/app/deploy/retirer.sh
set -euo pipefail
DOMAIN=sport.mael-llado.com
BASE=/opt/sport-suivi
[ "$(id -u)" -eq 0 ] || { echo "À lancer avec sudo." >&2; exit 1; }

if [ -f "$BASE/app/deploy/docker-compose.yml" ]; then
  docker compose -f "$BASE/app/deploy/docker-compose.yml" down   # sans -v : le volume reste
fi
rm -f /etc/nginx/sites-enabled/$DOMAIN /etc/nginx/sites-available/$DOMAIN \
      /etc/nginx/conf.d/sport-cloudflare-geo.conf \
      /etc/nginx/snippets/sport-cloudflare-realip.conf /etc/nginx/snippets/sport-security-headers.conf \
      /etc/cron.d/sport-suivi-backup
rm -rf /etc/ssl/sport-provisoire
if nginx -t >/dev/null 2>&1; then
  systemctl reload nginx
  echo "Nginx rechargé sans le site."
else
  nginx -t >&2 || true
  echo "nginx -t échoue : rien rechargé. Vérifier la configuration." >&2
  exit 1
fi
cat <<MSG
Retiré. La base est conservée (volume sport_suivi_pgdata) ainsi que les sauvegardes, secrets et certificat.
Pour tout effacer, à la main et en connaissance de cause :
  docker volume rm sport_suivi_pgdata ; rm -rf $BASE /var/www/sport.mael-llado.com* /var/backups/sport-suivi
  certbot delete --cert-name $DOMAIN
MSG
