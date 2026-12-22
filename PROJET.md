# Sport-Suivi — fiche projet

**Objectif** : app web mobile de suivi de musculation (dernière fois, PR, prochaine séance). Contexte complet : description du projet Multica.

**Stack** : front React 19 + TS + Vite + React Router + TanStack Query + SCSS + PWA · back Node/Express 5 + TS + Zod + Helmet · PostgreSQL 17 (Docker) + Drizzle · tests Vitest (+ Testing Library, Supertest) · ESLint. npm workspaces.

## Carte du dépôt
- `back/src/app.ts` : montage Express (en-têtes, routes, erreurs) · `back/src/routes/` : routes API · `back/src/config.ts` : variables d'env (Zod)
- `back/src/db/schema.ts` : schéma Drizzle · `back/drizzle/` : migrations générées (ne pas éditer à la main)
- `front/src/routes.tsx` : routes · `front/src/pages/` : écrans · `front/src/api.ts` : appels API · `front/src/styles/` : SCSS
- Tests : `*.test.ts(x)` à côté du code
- `docs/design/` : réservé à Léa (charte, tokens, maquettes)
- Ne jamais lire : `node_modules/`, `dist/`, `package-lock.json`, `back/drizzle/meta/`

## État
- Fait : socle (étape 3 hors mise en ligne) — /api/health, schéma MVP + migration init, routes front vides, PWA, tests/lint/build verts (MAEL-462)
- À faire : charte de Léa, connexion (étape 4), catalogue (5), saisie de séance (6), mise en production

## Décisions
- 2026-12-22 · Comptes créés par Maël, import free-exercise-db, Node/Express, Drizzle, calories+protéines en lot 2 · validé par Maël (via pilotage Claude, MAEL-462)

## À valider
- 2026-12-22 · Paul : base Docker exposée sur le port 5433 (5432 pris par Postgres.app) ; colonnes en anglais (`weight_kg`, `is_warmup`…) ; icône/couleurs PWA provisoires en attendant Léa

## Prochaine étape
Étape 4 : connexion (argon2id, session cookie HttpOnly, table sessions à ajouter).
