#!/usr/bin/env bash
# Génère la configuration « IP réelle Cloudflare » depuis la liste officielle.
# Usage : cloudflare-realip.sh > /tmp/cloudflare-realip.conf   (ne modifie rien lui-même)
# ATTENTION : set_real_ip_from est global à Nginx, donc il s'applique aussi au portfolio.
set -euo pipefail
v4=$(curl -fsS https://www.cloudflare.com/ips-v4)
v6=$(curl -fsS https://www.cloudflare.com/ips-v6)
grep -Eq '^[0-9.]+/[0-9]+$' <<<"$v4" || { echo "liste v4 inattendue" >&2; exit 1; }
grep -Eq '^[0-9a-f:]+/[0-9]+$' <<<"$v6" || { echo "liste v6 inattendue" >&2; exit 1; }
echo "# Généré le $(date -u +%F) depuis https://www.cloudflare.com/ips/"
while read -r r; do [ -n "$r" ] && echo "set_real_ip_from $r;"; done <<<"$v4"
while read -r r; do [ -n "$r" ] && echo "set_real_ip_from $r;"; done <<<"$v6"
echo "real_ip_header CF-Connecting-IP;"
