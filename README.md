# Sport-Suivi

App web de suivi de musculation, pensée pour le téléphone. Front React (PWA), API Express, PostgreSQL.

```
front/   React + Vite (PWA)
back/    API Express + Drizzle (schéma, migrations)
docs/    documentation ; docs/design/ = charte et maquettes (Léa)
```

## Prérequis

- Node.js 22 ou plus récent, npm
- Docker (pour PostgreSQL en local)

## Installation depuis zéro

```bash
git clone https://github.com/Mayel-0/Sport-Suivi.git
cd Sport-Suivi
cp .env.example .env        # puis changer POSTGRES_PASSWORD (et le reporter dans DATABASE_URL)
npm install
npm run db:up               # PostgreSQL dans Docker, port 5433 de la machine
npm run db:migrate          # crée les tables
npm run catalog:import      # importe le catalogue d'exercices (relançable)
npm run user:create -- mael@exemple.fr   # crée un compte, mot de passe demandé au clavier
npm run dev                 # API sur :3000, front sur http://localhost:5173
```

Après connexion, la page d'accueil affiche « API : ok · base : ok » quand tout est branché.

Tests sur base : créer une fois la base de test, puis renseigner `TEST_DATABASE_URL` dans `.env` (voir `.env.example`) :

```bash
docker compose exec db createdb -U sport sport_suivi_test
```

Sans `TEST_DATABASE_URL`, les tests qui touchent la base sont ignorés (avertissement affiché).
Le front appelle `/api` sur sa propre origine : en dev, Vite renvoie `/api` vers l'API (`API_URL` pour changer de cible) ; en production, Nginx fera de même.

Le port 5433 évite un conflit avec un PostgreSQL déjà installé sur la machine. Pour le changer : `POSTGRES_PORT` et `DATABASE_URL` dans `.env`.

## Commandes

| Commande | Rôle |
|---|---|
| `npm run dev` | API + front en mode développement |
| `npm test` | tests back et front (Vitest) |
| `npm run lint` | ESLint sur tout le dépôt |
| `npm run typecheck` | vérification TypeScript |
| `npm run build` | build de l'API (`back/dist`) et du front (`front/dist`) |
| `npm run db:up` | démarre PostgreSQL |
| `npm run db:migrate` | applique les migrations |
| `npm run catalog:import` | importe free-exercise-db (version figée, empreinte vérifiée) ; relançable sans doublon, ne touche pas aux machines perso |
| `npm run user:create -- <email>` | crée un compte sans passer par l'inscription |
| `npm run user:password -- <email>` | change le mot de passe et ferme les sessions du compte (pas de « mot de passe oublié » dans l'app) |
| `npm run db:generate -w back -- --name <nom>` | génère une migration après modification de `back/src/db/schema.ts` |

## API

| Méthode | Route | Réponse |
|---|---|---|
| GET | `/api/health` | `200 {"status":"ok","db":"ok"}`, ou `503` si la base ne répond pas (public) |
| POST | `/api/auth/login` | `{email, password}` → `200 {id, email, theme}` + cookie `sid` ; `401` identifiants faux ; `429` trop d'essais (public) |
| POST | `/api/auth/register` | `{email, password, site?}` → `201 {id, email, theme, restHours}` + cookie `sid` ; `400` email ou mot de passe invalide, champ piège `site` rempli ; `403` plafond de comptes (`REGISTER_MAX_USERS`) ; `409` email déjà pris ; `429` 20 essais / 15 min ou 5 comptes / h par IP, `REGISTER_MAX_PER_DAY` comptes / jour en tout (public) |
| POST | `/api/auth/logout` | `204`, session supprimée, cookie effacé |
| GET | `/api/me` | `200 {id, email, theme}` |
| PATCH | `/api/me` | `{theme: "system" \| "light" \| "dark"}` → `200 {id, email, theme}` |
| GET | `/api/muscle-groups` | `200 [{slug, name}]` (15 groupes, `slug` = code pour colorier le corps) |
| GET | `/api/exercises` | `?q=&muscle=<slug>&equipment=<code>&limit=30&offset=0` → `200 {items, total}` ; recherche sans accents, filtre sur le muscle principal ; machines perso puis noms français puis noms anglais |
| GET | `/api/exercises/:id` | `200 {id, name, originalName, equipment, equipmentName, kind, isCustom, primaryMuscles, secondaryMuscles}` ; `404` si inexistant ou machine d'un autre compte |
| POST | `/api/exercises` | machine perso `{name, equipment?, primaryMuscles, secondaryMuscles?}` → `201`, rattachée au compte connecté |

Toute autre route `/api` répond `401` sans session. Les requêtes d'écriture (POST, PATCH, DELETE) doivent porter un en-tête `Origin` égal à `APP_ORIGIN`, sinon `403`.

En production, les commandes se lancent depuis le build : `node --env-file=.env back/dist/cli/users.js create <email>`, `node --env-file=.env back/dist/cli/import-exercises.js`.

Catalogue : [free-exercise-db](https://github.com/yuhonas/free-exercise-db) (domaine public, Unlicense), sans les étirements ni le cardio, sans les photos. Traductions dans `back/src/catalog/names-fr.ts`, groupes et matériel dans `back/src/catalog/reference.ts`.

## Sécurité

- Secrets uniquement dans `.env` (ignoré par git). `.env.example` ne contient que des valeurs d'exemple.
- En-têtes de sécurité via Helmet, `X-Powered-By` retiré, corps JSON limité à 100 ko.
- Les erreurs internes sont journalisées côté serveur ; le client ne reçoit qu'un message générique.
- Mots de passe : argon2id (12 caractères minimum), saisis au clavier sans écho, jamais en argument.
- Session : jeton aléatoire de 32 octets dans un cookie `HttpOnly`, `SameSite=Lax`, `Secure` en production ; seul son hash SHA-256 est en base ; 30 jours.
- Connexion : même message et même temps de réponse que l'email existe ou non ; 5 échecs par email et 20 par IP sur 15 minutes.
- Supprimer un compte : passer par `deleteUser` (`back/src/auth/users.ts`), un `DELETE` direct sur `users` est bloqué dès que ses machines perso ont servi en séance.
