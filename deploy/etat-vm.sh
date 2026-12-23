#!/usr/bin/env bash
# État de la VM, en lecture seule, pour préparer la mise en production. À lancer par Maël :
#   bash deploy/etat-vm.sh
# Ne modifie rien. N'affiche jamais le contenu d'un .env, de l'environnement de PM2, de clés ou de mots de passe.
# (sudo est utilisé seulement pour lire ; s'il demande un mot de passe, il est saisi par Maël.)
# Lancé par ssh sans terminal : nvm n'est pas chargé, Node et PM2 sembleraient absents.
[ -s "$HOME/.nvm/nvm.sh" ] && . "$HOME/.nvm/nvm.sh" >/dev/null 2>&1
sec() { printf '\n== %s ==\n' "$1"; }
have() { command -v "$1" >/dev/null 2>&1; }

sec "1. Système"
grep -E '^(PRETTY_NAME)=' /etc/os-release 2>/dev/null; uname -m
df -h / | tail -1 | awk '{print "disque / : "$4" libres sur "$2" ("$5" utilisé)"}'
free -h | awk '/Mem:/ {print "mémoire : "$7" disponibles sur "$2}'

sec "2. Node"
have node && node -v || echo "node absent"
have npm && npm -v
ls /var/www 2>/dev/null | sed 's/^/site dans \/var\/www : /'

sec "3. PM2"
if ! have pm2; then
  echo "pm2 absent"
# pm2 -v et pm2 jlist démarreraient un daemon s'il n'y en a pas : on ne les appelle que s'il tourne.
elif ! pgrep -u "$(id -u)" -f 'PM2.*God Daemon' >/dev/null; then
  echo "pm2 installé, aucun daemon PM2 pour l'utilisateur $(id -un) (rien lancé)"
else
  pm2 -v
  echo "utilisateur qui lance pm2 (processus) :"; ps -eo user,comm | awk '$2 ~ /PM2/ {print "  "$1}' | sort -u
  pm2 jlist 2>/dev/null | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{try{JSON.parse(s).forEach(p=>console.log("  "+p.name+" : "+p.pm2_env.status+" (instances: "+(p.pm2_env.instances||1)+")"))}catch(e){console.log("  (lecture impossible)")}})'
fi
systemctl list-unit-files 2>/dev/null | grep -i '^pm2' | sed 's/^/service au boot : /' || true

sec "4. PostgreSQL"
have psql && psql --version || echo "psql absent"
systemctl is-active postgresql 2>/dev/null | sed 's/^/service postgresql : /'
have docker && docker ps --format '  conteneur : {{.Names}} ({{.Image}})' 2>/dev/null | grep -i postgres
ss -ltn 2>/dev/null | awk '$4 ~ /:5432$|:5433$/ {print "écoute : "$4}'
for f in /etc/postgresql/*/main/pg_hba.conf; do
  [ -e "$f" ] || continue
  echo "pg_hba (lignes actives, sans commentaires) : $f"
  (cat "$f" 2>/dev/null || sudo cat "$f" 2>/dev/null) | grep -vE '^\s*(#|$)'
done

sec "5. Nginx"
if have nginx; then
  nginx -v 2>&1
  echo "sites activés :"; ls /etc/nginx/sites-enabled 2>/dev/null | sed 's/^/  /'
  conf=$(sudo nginx -T 2>/dev/null)
  echo "$conf" | grep -E '^\s*server_name ' | sort -u | sed 's/^/  /'
  echo "certificats (chemins seulement) :"; echo "$conf" | grep -E '^\s*ssl_certificate ' | sort -u | sed 's/^/  /'
  echo "real_ip existant :"; echo "$conf" | grep -cE 'real_ip_header|set_real_ip_from' | sed 's/^/  lignes : /'
  echo "$conf" | grep -E 'real_ip_header' | sort -u | sed 's/^/  /'
else echo "nginx absent"; fi

sec "6. Pare-feu et accès direct"
have ufw && sudo ufw status 2>/dev/null | head -15
have iptables && sudo iptables -S 2>/dev/null | grep -E 'dport (22|80|443)' | head
ss -ltn 2>/dev/null | awk 'NR>1 {print "écoute : "$4}' | sort -u
echo "(la liste de sécurité Oracle se lit dans la console Oracle : non visible d'ici)"

sec "7. Cloudflare"
echo "Mode SSL (Full strict ?) : à lire dans Cloudflare > SSL/TLS. Non visible d'ici."
h=$(sudo nginx -T 2>/dev/null | grep -E '^\s*server_name ' | grep -v '_' | head -1 | awk '{print $2}' | tr -d ';')
[ -n "$h" ] && { echo "en-tête Cloudflare servi par $h (cf-ray présent = passe par Cloudflare) :"; curl -sI --max-time 8 "https://$h" | grep -iE '^(server|cf-ray)' | sed 's/^/  /'; }

sec "8. Espace pour les sauvegardes"
df -h /var/backups 2>/dev/null | tail -1 | awk '{print "/var/backups : "$4" libres"}'
echo
echo "Fin. Rien n'a été modifié."
