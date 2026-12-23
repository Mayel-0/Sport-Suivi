# Mise en production — sport.mael-llado.com

Base et API tournent en conteneurs Docker Compose, comme les autres projets de la VM. Rien n'est lancé sans Maël : ces fichiers sont à relire, puis à exécuter par lui.

## Ce qui est installé (et rien d'autre)

| Élément | Où | Détail |
|---|---|---|
| Base | conteneur `sport-suivi-db` | `postgres:17-alpine`, volume `sport_suivi_pgdata`, `127.0.0.1:5434`, 96 Mo |
| API | conteneur `sport-suivi-api` | `node:24-slim`, réseau de l'hôte, écoute `127.0.0.1:3200`, 200 Mo (tas Node limité à 128 Mo) |
| Front | `/var/www/sport.mael-llado.com` | servi par Nginx |
| Nginx | `sites-available/sport.mael-llado.com` (+ lien), `conf.d/sport-cloudflare-geo.conf`, `snippets/sport-*.conf` | ports 80 et 443 (IPv4) |
| Certificat | Certbot, `/etc/letsencrypt/live/sport.mael-llado.com` | défi sur le port 80, webroot `/var/www/sport-certbot` |
| Secrets | `/opt/sport-suivi/env/` (600) | mot de passe de la base généré sur place, jamais affiché |
| Sauvegarde | `/etc/cron.d/sport-suivi-backup`, `/var/backups/sport-suivi` | chaque nuit à 03:15, 14 jours |

Jamais touchés : les autres conteneurs, sites, bases, PM2 (projet forum), PostgreSQL 14 du système, le pare-feu.

## Points qui touchent le reste de la VM

- **Mémoire** : 96 + 200 Mo au maximum pour une VM de 956 Mo. `installer.sh` refuse de s'installer sans swap (un pic tuerait aussi les autres conteneurs). Pour en créer un, avec accord de Maël : `sudo fallocate -l 1G /swapfile && sudo chmod 600 /swapfile && sudo mkswap /swapfile && sudo swapon /swapfile && echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab`. Contournement : `ALLOW_NO_SWAP=1`.
- **IP réelle Cloudflare** : le réglage global existant est gardé. Si `real_ip_header` existe déjà ailleurs dans `/etc/nginx`, le snippet du site est vide. Sinon il contient les plages. Les deux niveaux ne se gênent pas : `set_real_ip_from` dans un `server` remplace celui de `http` pour ce site seulement.
- **Filtre Cloudflare** : `conf.d/sport-cloudflare-geo.conf` définit seulement la variable `$sport_via_cloudflare`. Le `return 403` est dans le server de Sport-Suivi. Accès direct à l'origine : 403.
- **Renouvellement du certificat** : le bloc port 80 sert `/.well-known/acme-challenge/` sans filtre, donc le filtre ne bloque pas Certbot. `--deploy-hook` recharge Nginx.
- **Port 80** : bloc dédié à `sport.mael-llado.com` (défi ACME + redirection HTTPS). Les autres vhosts ne bougent pas.
- **Docker Compose v2** (`docker compose`) est requis.

## Mettre en ligne

**1. Sur le Mac**, depuis le dépôt à jour (`main`) : construit front et back, fait l'archive (contrôle aussi le hash de la CSP).
```bash
bash deploy/paquet.sh                  # -> paquet/sport-suivi-<commit>.tar.gz
scp paquet/sport-suivi-*.tar.gz <vm>:/tmp/
```

**2. Sur la VM**
```bash
rm -rf /tmp/sport && mkdir /tmp/sport && tar -xzf /tmp/sport-suivi-*.tar.gz -C /tmp/sport
CERTBOT_EMAIL=ton@email sudo -E bash /tmp/sport/deploy/installer.sh
```
`CERTBOT_EMAIL` n'est utile que si Certbot n'a pas encore de compte. Le script vérifie d'abord (ports 3200 et 5434, mémoire, disque, swap, `nginx -t`), puis installe, migre, importe le catalogue si son contenu a changé (voir plus bas), publie le front, installe Nginx (retour arrière automatique si `nginx -t` échoue), obtient le certificat, programme la sauvegarde. Il s'arrête à la première erreur et se relance sans danger.

**Catalogue d'exercices.** Il est importé après les migrations et avant le démarrage de l'API, quand son contenu change : version de free-exercise-db, traductions, muscles revus, poids du corps, règles d'import. `/opt/sport-suivi/.catalogue-importe` garde l'empreinte du dernier catalogue importé (`deploy/catalogue.sh`).
- Relance sans changement : pas de réimport.
- Ancien fichier vide (installations d'avant l'empreinte) : réimport.
- Import raté (GitHub injoignable) : l'installation continue avec l'ancien catalogue et l'annonce par « ⚠ Import du catalogue raté ». L'empreinte n'est pas notée, le passage suivant réessaie.
- Forcer un réimport : `sudo rm /opt/sport-suivi/.catalogue-importe` puis relancer le script.

Le réimport ne touche ni aux séances ni aux machines perso. Les quatre cas s'essaient sur le Mac, après `npm run build` : `bash deploy/test-catalogue.sh`.

**3. Ensuite, par Maël seul**
```bash
# ton compte : le mot de passe se tape au clavier (12 caractères minimum), il ne passe par aucun agent
sudo docker compose -f /opt/sport-suivi/app/deploy/docker-compose.yml exec api node dist/cli/users.js create ton@email
sudo certbot renew --dry-run --cert-name sport.mael-llado.com
sudo bash /opt/sport-suivi/app/deploy/db/restore-test.sh      # attendu : « Restauration OK »
```
Changer un mot de passe (pas de « mot de passe oublié » dans l'app) : même commande avec `password` à la place de `create`. Plafond des inscriptions : `REGISTER_MAX_USERS` (100) et `REGISTER_MAX_PER_DAY` (20) dans `/opt/sport-suivi/env/api.env`, puis redémarrer l'API.

Puis ouvrir https://sport.mael-llado.com : connexion, console sans erreur CSP, corps 3D sur une fiche machine.

## Vérifier à la main

```bash
curl -s http://127.0.0.1:3200/api/health                                   # {"status":"ok","db":"ok"}
sudo ss -ltn | grep -E '3200|5434'                                         # 127.0.0.1 seulement
curl -sI https://sport.mael-llado.com/sw.js | grep -i cache-control        # no-store
sudo docker stats --no-stream sport-suivi-api sport-suivi-db               # mémoire
```

## Mettre à jour
Refaire l'étape 1 et la 2 : l'ancienne version reste dans `/opt/sport-suivi/app.prev` et l'ancien front dans `/var/www/sport.mael-llado.com.prev`. Si `paquet.sh` échoue sur la CSP, le script de thème de `front/index.html` a changé : mettre à jour `deploy/csp.txt` et `deploy/nginx/security-headers.conf`.

## Revenir en arrière
`sudo bash /opt/sport-suivi/app/deploy/retirer.sh` : arrête et supprime les conteneurs, retire le site Nginx, le filtre et la tâche cron, recharge Nginx après `nginx -t`. **La base (volume), les sauvegardes, les secrets, le certificat et le front sont conservés.** La commande pour tout effacer est affichée à la fin, à lancer à la main.

## Fichiers

`docker-compose.yml`, `Dockerfile` (npm ci du back seulement, code déjà compilé), `paquet.sh` (Mac), `installer.sh`, `retirer.sh`, `nginx/` (site, en-têtes, générateur des plages Cloudflare), `db/backup.sh`, `db/restore-test.sh`, `csp.txt` + `check-csp-hash.sh`, `etat-vm.sh` (état de la VM, lecture seule).
