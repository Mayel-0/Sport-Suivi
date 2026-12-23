#!/usr/bin/env bash
# Installe ou met à jour Sport-Suivi sur la VM. Relançable : chaque étape vérifie avant d'agir.
#   mkdir /tmp/sport && tar -xzf sport-suivi-XXXX.tar.gz -C /tmp/sport
#   sudo bash /tmp/sport/deploy/installer.sh
# Premier passage sans certificat : exporter CERTBOT_EMAIL=... (sinon le compte Certbot existant est réutilisé).
# Ne touche jamais aux autres conteneurs, sites, bases ni au pare-feu. S'arrête à la première erreur.
set -euo pipefail

DOMAIN=sport.mael-llado.com
BASE=/opt/sport-suivi
WEBROOT=/var/www/sport.mael-llado.com
ACME_ROOT=/var/www/sport-certbot
BACKUP_DIR=/var/backups/sport-suivi
SITE=/etc/nginx/sites-available/$DOMAIN
SITE_LINK=/etc/nginx/sites-enabled/$DOMAIN
GEO=/etc/nginx/conf.d/sport-cloudflare-geo.conf
SNIP=/etc/nginx/snippets
SELFSIGNED=/etc/ssl/sport-provisoire
API_PORT=3200
DB_PORT=5434
MIN_MEM_MB=200
MIN_DISK_MB=2048
SRC="$(cd "$(dirname "$0")/.." && pwd)"

say() { printf '\n▶ %s\n' "$*"; }
die() { printf '✗ %s\n' "$*" >&2; exit 1; }
need() { command -v "$1" >/dev/null 2>&1 || die "$1 est introuvable. $2"; }

# ---------- 0. Vérifications, avant toute modification ----------
say "Vérifications"
[ "$(id -u)" -eq 0 ] || die "À lancer avec sudo."
need docker "Docker doit déjà être installé (les autres projets l'utilisent)."
docker compose version >/dev/null 2>&1 || die "« docker compose » (v2) est requis. Le plugin est absent : voir le README."
need nginx "Nginx doit déjà être installé."
need curl ""
need openssl ""
[ -f "$SRC/back/dist/index.js" ] && [ -f "$SRC/front/dist/index.html" ] && [ -f "$SRC/deploy/docker-compose.yml" ] \
  || die "$SRC n'est pas un paquet complet (back/dist, front/dist, deploy). Refaire deploy/paquet.sh sur le Mac."
nginx -t >/dev/null 2>&1 || die "La configuration Nginx actuelle est déjà invalide : rien n'a été modifié, à corriger d'abord."

mem_mb=$(awk '/MemAvailable/ {print int($2/1024)}' /proc/meminfo)
swap_mb=$(awk '/SwapTotal/ {print int($2/1024)}' /proc/meminfo)
disk_mb=$(df -Pm /var/lib/docker 2>/dev/null | awk 'NR==2 {print $4}'); : "${disk_mb:=$(df -Pm / | awk 'NR==2 {print $4}')}"
[ "$mem_mb" -ge "$MIN_MEM_MB" ] || die "Mémoire disponible ${mem_mb} Mo (minimum ${MIN_MEM_MB} Mo)."
[ "$disk_mb" -ge "$MIN_DISK_MB" ] || die "Disque libre ${disk_mb} Mo (minimum ${MIN_DISK_MB} Mo)."
if [ "$swap_mb" -eq 0 ] && [ "${ALLOW_NO_SWAP:-0}" != 1 ]; then
  die "Aucun swap sur une VM de moins de 1 Go : un pic de mémoire tuerait des conteneurs (les autres projets aussi). Créer un swap (voir README) ou relancer avec ALLOW_NO_SWAP=1."
fi
echo "mémoire disponible ${mem_mb} Mo, swap ${swap_mb} Mo, disque libre ${disk_mb} Mo"

# Ports : chacun est vérifié seul, sauf si notre propre conteneur correspondant tourne déjà (relance).
running() { docker ps --format '{{.Names}}' | grep -qx "$1"; }
port_busy() { ss -ltn | awk '{print $4}' | grep -qE "[:.]$1\$"; }
if ! running sport-suivi-api && port_busy "$API_PORT"; then die "Le port $API_PORT est déjà utilisé sur la VM."; fi
if ! running sport-suivi-db && port_busy "$DB_PORT"; then die "Le port $DB_PORT est déjà utilisé sur la VM."; fi
for p in 80 443; do
  ss -ltn | awk '{print $4}' | grep -qE "[:.]$p\$" || die "Rien n'écoute sur le port $p : Nginx est-il démarré ?"
done

# ---------- 1. Fichiers de l'application ----------
say "Copie du paquet dans $BASE/app"
install -d -m 755 "$BASE"
if [ "$SRC" != "$BASE/app" ]; then
  rm -rf "$BASE/app.new"
  cp -a "$SRC" "$BASE/app.new"
  [ -d "$BASE/app" ] && { rm -rf "$BASE/app.prev"; mv "$BASE/app" "$BASE/app.prev"; }
  mv "$BASE/app.new" "$BASE/app"
fi
# L'archive vient du Mac : cp -a garde son propriétaire. Tout appartient à root (cron lance backup.sh en root).
chown -R root:root "$BASE/app"
COMPOSE=(docker compose -f "$BASE/app/deploy/docker-compose.yml")

# ---------- 2. Secrets (générés ici, jamais affichés, jamais écrasés) ----------
say "Fichiers d'environnement"
install -d -m 700 "$BASE/env"
if [ ! -f "$BASE/env/db.env" ]; then
  pw=$(openssl rand -hex 24)
  ( umask 077
    printf 'POSTGRES_USER=sport_app\nPOSTGRES_PASSWORD=%s\nPOSTGRES_DB=sport_suivi\n' "$pw" > "$BASE/env/db.env"
    printf 'NODE_ENV=production\nPORT=%s\nAPP_ORIGIN=https://%s\nDATABASE_URL=postgres://sport_app:%s@127.0.0.1:%s/sport_suivi\n' \
      "$API_PORT" "$DOMAIN" "$pw" "$DB_PORT" > "$BASE/env/api.env" )
  unset pw
  echo "créés (mode 600, dans $BASE/env)"
else
  [ -f "$BASE/env/api.env" ] || die "$BASE/env/db.env existe sans api.env : ne pas régénérer le mot de passe d'une base existante. Voir le README."
  echo "déjà présents, conservés"
fi
chmod 600 "$BASE/env/"*.env

# ---------- 3. Conteneurs ----------
say "Base de données"
"${COMPOSE[@]}" up -d --wait db
say "Image de l'API (npm ci --omit=dev, quelques minutes la première fois)"
"${COMPOSE[@]}" build api
say "Migrations"
"${COMPOSE[@]}" run --rm --no-deps api node dist/db/migrate.js
say "Catalogue d'exercices (réimporté quand son contenu change)"
# shellcheck source=deploy/catalogue.sh
. "$BASE/app/deploy/catalogue.sh"
catalogue_importer "$BASE" "${COMPOSE[@]}" run --rm --no-deps api node dist/cli/import-exercises.js
say "API"
"${COMPOSE[@]}" up -d --wait api
curl -fsS "http://127.0.0.1:$API_PORT/api/health" | grep -q '"status":"ok"' || die "L'API ne répond pas sur 127.0.0.1:$API_PORT."
echo "API ok sur 127.0.0.1:$API_PORT"

# ---------- 4. Front ----------
say "Front dans $WEBROOT"
rm -rf "$WEBROOT.new"
cp -a "$BASE/app/front/dist" "$WEBROOT.new"
if [ -d "$WEBROOT" ]; then rm -rf "$WEBROOT.prev"; mv "$WEBROOT" "$WEBROOT.prev"; fi
mv "$WEBROOT.new" "$WEBROOT"
chown -R root:root "$WEBROOT"; chmod -R go+rX "$WEBROOT"   # lisible par Nginx
install -d "$ACME_ROOT"

# ---------- 5. Nginx (nginx -t avant tout reload ; retour arrière si invalide) ----------
say "Nginx"
tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
bash "$BASE/app/deploy/nginx/cloudflare-realip.sh" "$tmp"
# IP réelle : déjà réglée globalement ? (on ignore notre propre snippet)
if grep -rlE 'real_ip_header' /etc/nginx --exclude=sport-cloudflare-realip.conf >/dev/null 2>&1; then
  echo "# IP réelle Cloudflare déjà réglée globalement : rien à ajouter ici." > "$tmp/sport-cloudflare-realip.conf"
  echo "IP réelle : réglage global existant conservé"
else
  echo "IP réelle : snippet propre au site installé"
fi

have_cert() { [ -s "/etc/letsencrypt/live/$DOMAIN/fullchain.pem" ]; }
# Sans certificat Let's Encrypt : 443 provisoire (auto-signé) qui ne sert que le défi ACME.
ensure_selfsigned() {
  [ -s "$SELFSIGNED/cert.pem" ] && return 0
  install -d -m 700 "$SELFSIGNED"
  openssl req -x509 -newkey rsa:2048 -nodes -days 90 -subj "/CN=$DOMAIN" \
    -keyout "$SELFSIGNED/key.pem" -out "$SELFSIGNED/cert.pem" 2>/dev/null
  chmod 600 "$SELFSIGNED/key.pem"
}
build_site() {
  cat "$BASE/app/deploy/nginx/sport-http.conf" > "$tmp/site.conf"
  echo >> "$tmp/site.conf"
  if have_cert; then
    cat "$BASE/app/deploy/nginx/sport-https.conf" >> "$tmp/site.conf"
  else
    ensure_selfsigned
    cat "$BASE/app/deploy/nginx/sport-https-provisoire.conf" >> "$tmp/site.conf"
  fi
}

install_nginx_files() {
  install -d "$SNIP"
  local backup="$tmp/avant"; mkdir -p "$backup"
  local f
  for f in "$SITE" "$GEO" "$SNIP/sport-cloudflare-realip.conf" "$SNIP/sport-security-headers.conf" "$SITE_LINK"; do
    if [ -e "$f" ] || [ -L "$f" ]; then cp -a "$f" "$backup/$(echo "$f" | tr / _)"; fi
  done
  cp "$tmp/site.conf" "$SITE"
  cp "$tmp/sport-cloudflare-geo.conf" "$GEO"
  cp "$tmp/sport-cloudflare-realip.conf" "$SNIP/sport-cloudflare-realip.conf"
  cp "$BASE/app/deploy/nginx/security-headers.conf" "$SNIP/sport-security-headers.conf"
  ln -sfn "$SITE" "$SITE_LINK"
  if nginx -t >/dev/null 2>&1; then
    systemctl reload nginx
    echo "Nginx rechargé"
  else
    nginx -t >&2 || true
    echo "Configuration invalide : retour arrière de nos fichiers, rien rechargé." >&2
    for f in "$SITE" "$GEO" "$SNIP/sport-cloudflare-realip.conf" "$SNIP/sport-security-headers.conf" "$SITE_LINK"; do
      saved="$backup/$(echo "$f" | tr / _)"
      if [ -e "$saved" ] || [ -L "$saved" ]; then cp -a "$saved" "$f"; else rm -f "$f"; fi
    done
    die "Nginx : configuration refusée par nginx -t."
  fi
}
build_site
install_nginx_files

# ---------- 6. Certificat (Certbot, défi sur le port 80 : le filtre Cloudflare ne s'y applique pas) ----------
if ! have_cert; then
  say "Certificat Let's Encrypt"
  need certbot "Installer certbot comme pour les autres sites."
  if ls /etc/letsencrypt/accounts/*/directory/* >/dev/null 2>&1; then
    account=()
  elif [ -n "${CERTBOT_EMAIL:-}" ]; then
    account=(--email "$CERTBOT_EMAIL" --agree-tos)
  else
    die "Aucun compte Certbot sur cette VM : relancer avec CERTBOT_EMAIL=adresse sudo -E bash ..."
  fi
  # Le défi doit être lisible depuis Internet par http://$DOMAIN (Cloudflare compris) : on le vérifie avant.
  tok="sport-$(openssl rand -hex 8)"
  chal="$ACME_ROOT/.well-known/acme-challenge"
  install -d "$chal"
  printf '%s' "$tok" > "$chal/$tok"; chmod 644 "$chal/$tok"
  got=$(curl -fsSL --max-time 20 "http://$DOMAIN/.well-known/acme-challenge/$tok" 2>/dev/null || true)
  rm -f "$chal/$tok"
  [ "$got" = "$tok" ] || die "Le défi n'est pas lisible depuis Internet sur http://$DOMAIN/.well-known/acme-challenge/. Vérifier : DNS de $DOMAIN (A vers cette VM, proxy Cloudflare activé), Cloudflare en SSL « Full », et que Nginx répond bien pour ce nom (nginx -T | grep -n $DOMAIN). Rien d'autre n'a été modifié ; relancer le script après correction."
  echo "Défi lisible depuis Internet : ok"
  certbot certonly --webroot -w "$ACME_ROOT" -d "$DOMAIN" --non-interactive "${account[@]}" \
    --deploy-hook "systemctl reload nginx"
  build_site
  install_nginx_files
fi

# ---------- 7. Sauvegarde quotidienne ----------
say "Sauvegarde"
install -d -m 700 "$BACKUP_DIR"
printf '# Sport-Suivi : sauvegarde de la base, chaque nuit (installer.sh)\n15 3 * * * root %s >> %s/backup.log 2>&1\n' \
  "$BASE/app/deploy/db/backup.sh" "$BACKUP_DIR" > /etc/cron.d/sport-suivi-backup
chmod 644 /etc/cron.d/sport-suivi-backup
bash "$BASE/app/deploy/db/backup.sh"

# ---------- 8. Vérification finale ----------
say "Vérification"
if have_cert; then
  code=$(curl -ks -o /dev/null -w '%{http_code}' --resolve "$DOMAIN:443:127.0.0.1" "https://$DOMAIN/api/health")
  [ "$code" = 200 ] || die "https://$DOMAIN/api/health répond $code en local (attendu 200)."
  echo "HTTPS local ok (200)"
fi
cat <<MSG

✓ Installation terminée.
Reste à faire par Maël :
  1. Créer ton compte (mot de passe tapé au clavier, jamais en argument) :
     sudo docker compose -f $BASE/app/deploy/docker-compose.yml exec api node dist/cli/users.js create ton@email
  2. Tester le renouvellement : sudo certbot renew --dry-run --cert-name $DOMAIN
  3. Tester la restauration : sudo bash $BASE/app/deploy/db/restore-test.sh
  4. Ouvrir https://$DOMAIN
MSG
