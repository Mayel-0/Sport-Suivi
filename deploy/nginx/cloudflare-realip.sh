#!/usr/bin/env bash
# Génère, depuis la liste officielle Cloudflare, les deux fichiers Nginx propres au site Sport-Suivi :
#   sport-cloudflare-realip.conf  (snippet inclus dans le server : IP réelle)
#   sport-cloudflare-geo.conf     (bloc geo à mettre dans conf.d : $sport_via_cloudflare)
# Usage : cloudflare-realip.sh <dossier de sortie>   (n'installe rien, ne touche pas à Nginx)
set -euo pipefail
out="${1:?usage: $0 <dossier de sortie>}"
mkdir -p "$out"
v4=$(curl -fsS https://www.cloudflare.com/ips-v4)
v6=$(curl -fsS https://www.cloudflare.com/ips-v6)
grep -Eq '^[0-9.]+/[0-9]+$' <<<"$v4" || { echo "liste v4 inattendue" >&2; exit 1; }
grep -Eq '^[0-9a-f:]+/[0-9]+$' <<<"$v6" || { echo "liste v6 inattendue" >&2; exit 1; }
ranges=$(printf '%s\n%s\n' "$v4" "$v6" | grep -v '^$')
stamp="# Généré le $(date -u +%F) depuis https://www.cloudflare.com/ips/"
{
  echo "$stamp"
  while read -r r; do echo "set_real_ip_from $r;"; done <<<"$ranges"
  echo "real_ip_header CF-Connecting-IP;"
} > "$out/sport-cloudflare-realip.conf"
{
  echo "$stamp"
  echo "geo \$realip_remote_addr \$sport_via_cloudflare {"
  echo "    default 0;"
  echo "    127.0.0.1/32 1;   # vérifications locales (curl --resolve)"
  while read -r r; do echo "    $r 1;"; done <<<"$ranges"
  echo "}"
} > "$out/sport-cloudflare-geo.conf"
echo "Écrit : $out/sport-cloudflare-realip.conf et $out/sport-cloudflare-geo.conf"
