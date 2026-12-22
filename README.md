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
npm run dev                 # API sur :3000, front sur http://localhost:5173
```

La page d'accueil affiche « API : ok · base : ok » quand tout est branché.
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
| `npm run db:generate -w back -- --name <nom>` | génère une migration après modification de `back/src/db/schema.ts` |

## API

| Méthode | Route | Réponse |
|---|---|---|
| GET | `/api/health` | `200 {"status":"ok","db":"ok"}`, ou `503` si la base ne répond pas |

## Sécurité

- Secrets uniquement dans `.env` (ignoré par git). `.env.example` ne contient que des valeurs d'exemple.
- En-têtes de sécurité via Helmet, `X-Powered-By` retiré, corps JSON limité à 100 ko.
- Les erreurs internes sont journalisées côté serveur ; le client ne reçoit qu'un message générique.
