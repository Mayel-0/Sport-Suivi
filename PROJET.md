# Sport-Suivi — fiche projet

**Objectif** : app web mobile de suivi de musculation (dernière fois, PR, prochaine séance). Contexte complet : description du projet Multica.

**Stack** : front React 19 + TS + Vite + React Router + TanStack Query + SCSS + PWA · back Node/Express 5 + TS + Zod + Helmet · PostgreSQL 17 (Docker) + Drizzle · tests Vitest (+ Testing Library, Supertest) · ESLint. npm workspaces.

## Carte du dépôt
- `back/src/app.ts` : montage Express (en-têtes, CSRF, auth par défaut, routes, erreurs) · `back/src/routes/` : routes API · `back/src/auth/` : mots de passe, sessions, comptes, middlewares · `back/src/cli/users.ts` : création de compte / mot de passe · `back/src/config.ts` : variables d'env (Zod)
- `back/src/db/schema.ts` : schéma Drizzle · `back/drizzle/` : migrations générées (ne pas éditer à la main)
- `front/src/routes.tsx` : routes · `front/src/pages/` : écrans · `front/src/api.ts` : appels API · `front/src/styles/` : SCSS
- Tests : `*.test.ts(x)` à côté du code · `back/src/test/` : app et base de test (`TEST_DATABASE_URL`)
- Front auth : `front/src/auth.ts` (useMe), `front/src/RequireAuth.tsx` (garde), `pages/LoginPage.tsx`, `pages/ProfilePage.tsx`
- `docs/design/` : réservé à Léa (charte, tokens, maquettes)
- Ne jamais lire : `node_modules/`, `dist/`, `package-lock.json`, `back/drizzle/meta/`

## État
- Fait : socle (étape 3 hors mise en ligne) — /api/health, schéma MVP + migration init, routes front vides, PWA, tests/lint/build verts (MAEL-462)
- Fait : connexion (étape 4, MAEL-466) — login/logout/me, sessions en base, limites, CSRF, commande de comptes, /login et /profil (structure seule), PR `feat/connexion` à relire
- À faire : charte de Léa (style de /login), catalogue (5), saisie de séance (6), mise en production

## Pour Hector (mise en production)
- IP réelle derrière Cloudflare : Nginx `set_real_ip_from` pour chaque plage de https://www.cloudflare.com/ips/ + `real_ip_header CF-Connecting-IP;`, puis `proxy_set_header X-Forwarded-For $remote_addr;` (écraser, ne pas ajouter). Express ne fait confiance qu'à Nginx en local (`trust proxy loopback`).
- Pare-feu : 443 ouvert aux seules IP Cloudflare, port de l'API (3000) fermé vers l'extérieur ; sinon l'en-tête CF-Connecting-IP est falsifiable.
- `.env` de prod : `NODE_ENV=production`, `APP_ORIGIN=https://sport.mael-llado.com`. Un seul process PM2 (limites de connexion en mémoire).

## Décisions
- 2026-12-22 · Comptes créés par Maël, import free-exercise-db, Node/Express, Drizzle, calories+protéines en lot 2 · validé par Maël (via pilotage Claude, MAEL-462)
- 2026-12-22 · Port 5433 et colonnes en anglais · validé par Maël (via pilotage Claude, MAEL-466)

## À valider
- 2026-12-22 · Paul : icône/couleurs PWA provisoires en attendant Léa
- 2026-12-22 · Paul : session 30 jours fixe ; 5 échecs/email et 20/IP par 15 min ; mot de passe 12 caractères min. ; suppression de compte via `deleteUser` (restrict gardé sur workout_exercises)

## Prochaine étape
Relecture de la PR connexion, puis étape 5 : catalogue (import free-exercise-db).
