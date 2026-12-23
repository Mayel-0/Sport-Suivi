# Mise en production — sport.mael-llado.com

Ces fichiers sont **préparés, pas exécutés**. Rien n'a été fait sur la VM, le DNS, Cloudflare ni le pare-feu. Maël valide chaque bloc avant de le lancer, et lit d'abord la section « Ce qui peut toucher le portfolio ».

Chemins choisis (à adapter si la VM diffère) : code `/var/www/sport-suivi/app`, front servi depuis `/var/www/sport-suivi/front`, configuration `/etc/sport-suivi/api.env`, sauvegardes `/var/backups/sport-suivi`, utilisateur système `sportapp`.

## Contenu

| Fichier | Rôle |
|---|---|
| `nginx/sport.conf` | site Nginx : front statique, `/api` vers 127.0.0.1:3000, cache |
| `nginx/security-headers.conf` | HSTS, nosniff, Referrer-Policy, CSP (inclus dans chaque location) |
| `nginx/cloudflare-realip.sh` | génère les `set_real_ip_from` depuis la liste officielle Cloudflare |
| `csp.txt`, `check-csp-hash.sh` | CSP de référence ; le contrôle échoue si le script de thème de `front/index.html` change |
| `pm2/ecosystem.config.cjs` | un seul process PM2 |
| `api.env.example` | modèle de `.env` de production, sans secret |
| `db/setup.sql`, `backup.sh`, `restore-test.sh` | base dédiée, sauvegarde quotidienne, test de restauration |

## Ce qui peut toucher le portfolio

1. **Pare-feu « 443 ouvert aux seules IP Cloudflare »** : si cette règle n'existe pas encore sur la VM, l'ajouter s'applique à **tout** le port 443, donc au portfolio aussi. Si le portfolio est joint en direct (hors Cloudflare : test par IP, monitoring, autre CDN), il devient injoignable. Vérifier d'abord que le portfolio passe bien par Cloudflare (orange dans le DNS). Ne pas fermer l'accès SSH par erreur.
2. **`set_real_ip_from` / `real_ip_header`** sont globaux dans Nginx : le portfolio verra lui aussi l'IP réelle du visiteur au lieu de celle de Cloudflare (ses logs et toute limitation par IP changent). Plutôt bénéfique, mais à savoir. Si le portfolio a déjà ces lignes, ne pas les doubler (Nginx refuse un doublon).
3. **Rechargement de Nginx** : toujours `nginx -t` avant `systemctl reload nginx`. Un fichier invalide ne coupe rien si le test échoue, mais un rechargement réussi touche tous les sites.
4. **PostgreSQL de la VM** : si le portfolio en utilise un, on y ajoute seulement un rôle et une base. Ne rien changer à `pg_hba.conf` ni `postgresql.conf` si l'écoute locale suffit. Si PostgreSQL n'existe pas sur la VM, il faut l'installer (ou le lancer en Docker) : à décider ensemble.
5. **Node et PM2** : si le portfolio tourne déjà sous PM2, utiliser le **même** PM2 sans `pm2 kill`, `pm2 delete all` ni `pm2 restart all`. Toujours nommer `sport-suivi-api`.
6. **Mise à jour de Node** : Sport-Suivi demande Node 22 ou plus. Ne pas changer la version globale si le portfolio en dépend.

## Étapes

Chaque étape donne la commande, la vérification, puis le retour en arrière. Ne passer à la suivante que si la vérification est bonne.

### 0. Avant de commencer
```bash
node -v            # >= 22
pm2 -v
nginx -v
psql --version
sudo nginx -T | grep -n "real_ip\|server_name"   # voir ce qui existe déjà (portfolio)
```
Noter les réponses : elles remplissent la liste en fin de document.

### 1. Récupérer le code
```bash
sudo useradd --system --create-home --shell /usr/sbin/nologin sportapp   # si absent
sudo install -d -o sportapp -g sportapp /var/www/sport-suivi
sudo -u sportapp git clone https://github.com/Mayel-0/Sport-Suivi /var/www/sport-suivi/app
cd /var/www/sport-suivi/app && sudo -u sportapp git checkout main
```
Vérification : `git -C /var/www/sport-suivi/app log -1 --oneline`.
Retour : `sudo rm -rf /var/www/sport-suivi`.

### 2. Base et utilisateur PostgreSQL dédiés
```bash
APP_PW=$(openssl rand -base64 24 | tr -d '/+=')
sudo -u postgres psql -v mdp="$APP_PW" -f /var/www/sport-suivi/app/deploy/db/setup.sql
echo "$APP_PW"     # à recopier à l'étape 3, puis : unset APP_PW
```
Vérification : `PGPASSWORD=... psql -h 127.0.0.1 -U sport_app sport_suivi -c '\conninfo'` ; et `sudo -u postgres psql -c '\l'` montre la base du portfolio intacte.
Retour : `sudo -u postgres psql -c 'DROP DATABASE sport_suivi' -c 'DROP ROLE sport_app'`.

### 3. Fichier d'environnement
```bash
sudo install -d -m 750 -o root -g sportapp /etc/sport-suivi
sudo cp /var/www/sport-suivi/app/deploy/api.env.example /etc/sport-suivi/api.env
sudo chown root:sportapp /etc/sport-suivi/api.env && sudo chmod 640 /etc/sport-suivi/api.env
sudoedit /etc/sport-suivi/api.env      # remplacer REMPLACER par le mot de passe de l'étape 2
```
Vérification : `sudo grep -c REMPLACER /etc/sport-suivi/api.env` doit afficher 0.
Retour : `sudo rm -r /etc/sport-suivi`.

### 4. Installer, construire, migrer
```bash
cd /var/www/sport-suivi/app
sudo -u sportapp npm ci
npm run check:csp                      # doit afficher deux « OK »
sudo -u sportapp npm run build
sudo -u sportapp bash -c 'set -a; . /etc/sport-suivi/api.env; set +a; npm run db:migrate && npm run catalog:import'
```
Vérification : « Migrations appliquées. » puis « Catalogue importé : 741 exercices… » (chiffres de la fiche projet).
Retour : refaire l'étape 2 (base vide).

### 5. Publier le front
```bash
sudo rsync -a --delete /var/www/sport-suivi/app/front/dist/ /var/www/sport-suivi/front/
```
Vérification : `ls /var/www/sport-suivi/front` montre `index.html`, `sw.js`, `manifest.webmanifest`, `assets/`.
Retour : le dossier précédent n'est pas gardé ; pour une mise à jour, copier d'abord `front/` en `front.prev/`.

### 6. Lancer l'API avec PM2
```bash
cd /var/www/sport-suivi/app
sudo -u sportapp pm2 start deploy/pm2/ecosystem.config.cjs
sudo -u sportapp pm2 save
```
Vérification : `curl -s http://127.0.0.1:3000/api/health` → `{"status":"ok","db":"ok"}` ; et `ss -ltn | grep 3000` montre `127.0.0.1:3000` et **pas** `0.0.0.0:3000` ni `*:3000`.
Retour : `pm2 delete sport-suivi-api` (nom exact, jamais `all`).
Démarrage au boot : si PM2 n'a pas déjà son service, `pm2 startup` affiche une commande `sudo` à relire avant de la lancer.

### 7. Nginx
```bash
sudo bash /var/www/sport-suivi/app/deploy/nginx/cloudflare-realip.sh > /tmp/cloudflare-realip.conf
head -3 /tmp/cloudflare-realip.conf     # lire : plages + real_ip_header
```
Si `sudo nginx -T` (étape 0) n'a aucun `real_ip_header` :
```bash
sudo cp /tmp/cloudflare-realip.conf /etc/nginx/conf.d/cloudflare-realip.conf
```
Puis le site :
```bash
sudo install -d /etc/nginx/snippets
sudo cp deploy/nginx/security-headers.conf /etc/nginx/snippets/sport-security-headers.conf
sudo cp deploy/nginx/sport.conf /etc/nginx/sites-available/sport.mael-llado.com
sudoedit /etc/nginx/sites-available/sport.mael-llado.com    # chemins du certificat
sudo ln -s /etc/nginx/sites-available/sport.mael-llado.com /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
```
Vérification : `nginx -t` répond « successful » ; `curl -sk --resolve sport.mael-llado.com:443:127.0.0.1 https://sport.mael-llado.com/api/health` répond ok ; le portfolio répond toujours comme avant.
Retour : `sudo rm /etc/nginx/sites-enabled/sport.mael-llado.com /etc/nginx/conf.d/cloudflare-realip.conf && sudo nginx -t && sudo systemctl reload nginx`.

### 8. DNS Cloudflare (par Maël, dans l'interface)
Créer `sport` (A ou CNAME comme pour le portfolio), proxy **activé**, SSL/TLS en « Full (strict) ». Retour : supprimer l'enregistrement.

### 9. Pare-feu (par Maël, après avoir lu « Ce qui peut toucher le portfolio »)
Ouvrir 443 aux seules plages de `/tmp/cloudflare-realip.conf` ; ne pas ouvrir 3000 (la liste de sécurité Oracle et le pare-feu de la VM). À faire **en dernier** et à tester depuis le portfolio avant de se déconnecter. Retour : remettre la règle précédente (la noter avant).

### 10. Vérifications depuis Internet
```bash
curl -sI https://sport.mael-llado.com/ | grep -i "strict-transport\|content-security\|nosniff\|referrer\|cache-control"
curl -sI https://sport.mael-llado.com/sw.js | grep -i cache-control        # no-store
curl -sI https://sport.mael-llado.com/assets/$(ls /var/www/sport-suivi/front/assets | grep -m1 '\.css$') | grep -i cache-control   # 1 an
curl -s https://sport.mael-llado.com/api/health
```
Dans le navigateur : ouvrir le site, console sans erreur CSP, fiche d'un exercice avec le corps 3D (sans `wasm-unsafe-eval` il disparaît sans message).

### 11. Compte de Maël (par Maël seul)
Le mot de passe se tape au clavier, masqué, jamais en argument ni via un agent :
```bash
cd /var/www/sport-suivi/app
sudo -u sportapp bash -c 'set -a; . /etc/sport-suivi/api.env; set +a; npm run user:create -- ton@email'
```
(12 caractères minimum.) Vérification : connexion sur https://sport.mael-llado.com/login. Mot de passe oublié : `npm run user:password -- ton@email` de la même façon.

### 12. Sauvegarde quotidienne (14 jours) et test de restauration
Fichier lisible par `sportapp` seul : `/etc/sport-suivi/backup.env` (chmod 600) contenant
`BACKUP_DB_URL=postgres://sport_app:MOTDEPASSE@127.0.0.1:5432/sport_suivi`.
```bash
sudo install -d -m 700 -o sportapp -g sportapp /var/backups/sport-suivi
sudo -u sportapp bash -c 'set -a; . /etc/sport-suivi/backup.env; set +a; /var/www/sport-suivi/app/deploy/db/backup.sh'
```
Cron (`sudo -u sportapp crontab -e`), tous les jours à 03:15 :
```
15 3 * * * set -a; . /etc/sport-suivi/backup.env; set +a; /var/www/sport-suivi/app/deploy/db/backup.sh >> /var/backups/sport-suivi/backup.log 2>&1
```
Test de restauration (base jetable `sport_suivi_restore_test`, `sport_suivi` n'est jamais touchée) :
```bash
ADMIN_DB_URL=postgres://postgres@127.0.0.1:5432/postgres /var/www/sport-suivi/app/deploy/db/restore-test.sh
```
Attendu : `users=…`, `exercises=…`, « Restauration OK ». À refaire une fois après la création du compte, puis tous les trimestres. Les sauvegardes restent sur la même VM : prévoir une copie hors VM (à décider).

### Mise à jour ultérieure
`git pull` dans `app/`, `npm ci`, `npm run check:csp`, `npm run build`, migrer, rsync du front, `pm2 restart sport-suivi-api`. Si `check:csp` échoue, le script de thème de `front/index.html` a changé : mettre à jour le hash dans `deploy/csp.txt` et `deploy/nginx/security-headers.conf`, puis recopier le snippet.

## Ce que je dois savoir de la VM
1. Système et version (`lsb_release -a`), architecture (Oracle Ampere = ARM) : le module `@node-rs/argon2` a besoin de son binaire ARM, vérifié à l'étape 4.
2. Version de Node, et si le portfolio dépend d'une version précise.
3. PM2 : utilisateur qui le lance, service au boot déjà en place ?
4. PostgreSQL : installé sur la VM ou en Docker, version, port, authentification locale (`pg_hba.conf`).
5. Nginx : où sont les sites, certificat d'origine (Cloudflare Origin CA ou Let's Encrypt, chemins), s'il existe déjà un `real_ip_header`.
6. Le portfolio passe-t-il uniquement par Cloudflare ? Y a-t-il déjà une règle de pare-feu sur 443 (iptables/ufw/liste de sécurité Oracle) ?
7. Mode SSL de Cloudflare pour `mael-llado.com` (Full strict ?).
8. Espace disque libre et destination d'une copie hors VM des sauvegardes.
