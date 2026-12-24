# Sport-Suivi — fiche projet

**Objectif** : app web mobile de suivi de musculation (dernière fois, PR, prochaine séance). Contexte complet : description du projet Multica.

**Stack** : front React 19 + TS + Vite + React Router + TanStack Query + SCSS + PWA · back Node/Express 5 + TS + Zod + Helmet · PostgreSQL 17 (Docker) + Drizzle · tests Vitest (+ Testing Library, Supertest) · ESLint. npm workspaces.

## Carte du dépôt
- `back/src/app.ts` : montage Express (en-têtes, CSRF, auth par défaut, routes, erreurs) · `back/src/routes/` : routes API · `back/src/auth/` : mots de passe, sessions, comptes, middlewares · `back/src/cli/users.ts` : création de compte / mot de passe · `back/src/config.ts` : variables d'env (Zod)
- `back/src/db/schema.ts` : schéma Drizzle · `back/drizzle/` : migrations générées (ne pas éditer à la main)
- `back/src/catalog/` : catalogue (import, traductions `names-fr.ts`, groupes/matériel/faisceaux `reference.ts`, requêtes `exercises.ts`, poids du corps `bodyweight.ts`, muscles relus `muscles-revus.ts` + `docs/muscles.md`) · `back/src/cli/` : commandes (comptes, import)
- `back/src/workouts/suggestion.ts` : règles de proposition (pures, testées) · `suggestion-query.ts` : lecture en base
- `front/src/history/` : requêtes et formats de l'historique · `front/src/workout/SuggestedWorkout.tsx` : proposition sur l'accueil
- `back/src/routes/account.ts` + `back/src/auth/export.ts` : export et suppression du compte · `back/src/workouts/summary.ts` : groupe et PR de l'historique · `front/src/account/` : réglages du profil
- `front/src/routes.tsx` : routes · `front/src/pages/` : écrans · `front/src/api.ts` : appels API · `front/src/styles/` : SCSS
- Départ et Mes séances : `front/src/workout/Depart.tsx` (onglets, Perso), `MesSeances.tsx`, `refaire.ts` (Plus / Pareil / Moins), `ChoixMachine.tsx` (ajout de machine) · `back/src/workouts/saved.ts` + `back/src/routes/saved.ts` · pictos : `back/src/catalog/pictos.ts` (liste fermée), `front/src/ui/Picto.tsx` + `pictos-data.ts` (généré depuis `pictos.js` de Léa)
- Séance : `back/src/workouts/` (requêtes, règles PR dans `stats.ts`) + `back/src/routes/workouts.ts` · front `front/src/workout/` (IndexedDB `store.ts`, file d'envoi `sync.ts`, gestes `actions.ts`, PR `records.ts`) + `pages/WorkoutPage.tsx`
- Tests : `*.test.ts(x)` à côté du code · aides : `back/src/test/`, `front/src/test-utils.tsx` · `back/src/test/` : app et base de test (`TEST_DATABASE_URL`)
- Front auth : `front/src/auth.ts` (useMe), `front/src/RequireAuth.tsx` (garde), `pages/LoginPage.tsx`, `pages/RegisterPage.tsx` (+ `AuthParts.tsx`), `pages/ProfilePage.tsx`
- Inscription : `back/src/routes/register.ts` + `registerUser` dans `back/src/auth/users.ts` ; file argon2 dans `back/src/auth/password.ts`
- Design intégré : `front/src/styles/` (`tokens.scss` de Léa + `rouge()`, `_base.scss`, un partiel par écran dans `ecrans/`) · `front/src/ui/` (trame, barre basse, feuilles, alertes, icônes, corps 2D, `CorpsFiche.tsx`) · `front/src/theme.ts`
- Corps 3D : `front/src/corps3d/corps3d.js` (copie du module de Diane, ne pas modifier ici) · `front/src/corps3d/corps.glb` (importé par Vite, nom à empreinte) + `ATTRIBUTION.md` (CC BY-SA 4.0)
- `docs/design/` : réservé à Léa (charte, tokens, maquettes) · `docs/integration/` : planches maquette / app, mesures, scripts de captures
- Ne jamais lire : `node_modules/`, `dist/`, `package-lock.json`, `back/drizzle/meta/`

## État
- Fait : socle (étape 3 hors mise en ligne) — /api/health, schéma MVP + migration init, routes front vides, PWA, tests/lint/build verts (MAEL-462)
- Fait : connexion (étape 4, MAEL-466) — login/logout/me, sessions en base, limites, CSRF, commande de comptes, /login et /profil (structure seule), fusionnée dans main
- Fait : catalogue (étape 5, MAEL-468) — import free-exercise-db (741 exercices, 103 en français), 15 groupes, routes catalogue + machines perso isolées par compte, /exercices et /exercices/:id (structure seule), thème dans le compte (/profil) ; fusionné dans main
- Fait : saisie de séance + dernière fois/PR (étapes 6 et 7 côté API, MAEL-470) — routes séance/séries rejouables par id client, une séance en cours par compte, GET /exercises/:id/stats, /seance/:id hors ligne (IndexedDB + file d'envoi), PR signalé hors ligne ; fusionné dans main
- Fait : proposition de séance (étape 8, MAEL-471) — GET /api/workouts/suggestion (?group=, ?rest=), accueil (accepter / changer de groupe / retirer un exercice / refuser, dernière proposition gardée hors ligne), fiche machine (dernière fois, PR, historique), /historique et /historique/:id (suppression confirmée) ; fusionné dans main
- Fait : compte (MAEL-471) — repos réglable enregistré dans le compte (`users.rest_hours`, 48 h, utilisé par la proposition), export JSON (GET /api/me/export), suppression du compte (DELETE /api/me, mot de passe redemandé, 5 échecs / 15 min par compte, effacement en base et sur le téléphone) ; GET /api/workouts renvoie `split` et `hasPr` (3 requêtes par page) ; fusionné dans main
- Fait : design v4 de Léa intégré sur les 7 écrans + corps 3D de Diane sur la fiche (MAEL-471, branche `feat/design`, PR 6 à relire, corrections de relecture faites) — three.js et le modèle hors du paquet de départ et du précache, chargés à la demande, corps 2D en secours ; tutoiement partout ; planches et mesures dans `docs/integration/`
- Fait (préparé, rien exécuté sur la VM) : mise en production (MAEL-472) — API sur 127.0.0.1 en production, `deploy/` en Docker Compose (installer/retirer, Nginx + Certbot, sauvegarde 14 j, test de restauration), `npm run check:csp`. Reste l'exécution par Maël
- Fait (MAEL-473, fusionné dans main) : titres de l'accueil et de la fiche qui grandissent avec le texte, contrôle des débordements et de la ponctuation seule en début de ligne dans les captures (`docs/integration/outils/ecrans.mjs`) ; inscription ouverte — POST /api/auth/register, /inscription (structure seule)
- Fait (MAEL-473, PR 11 fusionnée dans main le 2026-12-23, 255 tests verts sur main) : design v4.1 de Léa validé par Maël — écran d'inscription (tous les états) et lien depuis la connexion, accueil sans séance, lancement dans index.html (police préchargée, jamais bloqué : 6 s au plus), squelettes sur 5 écrans (CLS ≤ 0,0005), fondu 2D → 3D, mouvements de `mouvement.css`, page « Réessayer » aux couleurs de l'app, lectures coupées à 10 s, rebond de 500 ms sur Valider ; mesures dans `docs/integration/` (`mesures-v41.md`, `cls-v41.md`, `mouvements-v41.md`)
- Fait (MAEL-476, PR 14 fusionnée, rien de codé) : `docs/entrainement/guide.md`, règles d'entraînement sourcées (ACSM 2009 et 2026, méta-analyses) et tableau de règles R1 à R12 pour les tickets 13 et 14
- Pas encore dans l'app : vérification de l'email, mot de passe oublié. Changer un mot de passe : `npm run user:password -- <email>` en local, sur la VM `sudo docker compose -f /opt/sport-suivi/app/deploy/docker-compose.yml exec api node dist/cli/users.js password <email>` (ferme les sessions du compte)
- Fait (MAEL-475, PR 12 et 13 à relire) : A — 63 exercices « other » / swiss ball passés au poids du corps (migration 0006, séries à 0 kg → sans lest), lest facultatif « Poids du corps + 5 kg × 8 » ; B — 137 exercices relus (103 FR + machines) d'après l'atlas UW, groupe Cou, middle back → trapèzes, faisceaux (table `exercise_portions`, migration 0007) utilisés par la proposition. Après déploiement : `db:migrate` puis `catalog:import`
- Fait (MAEL-477, PR à relire, rien fusionné) : départ en 3 onglets retenus (Proposée, Perso, Mes séances) ; « Combien de machines ? » 3/4/5/6+ retenu, liste coupée sans rechargement ; fin de liste « Ajouter une machine » / « Terminer » ; séance perso vide (choix de la 1re machine = la page) ; machine déjà dans la séance jamais reproposée ; pictos de Léa dans les listes (repli neutre) ; Mes séances (garder à la fin, préparer, favori, modifier, supprimer, refaire Plus/Pareil/Moins selon R2), hors ligne par la file d'envoi ; proposition par places ordonnées par groupe (`back/src/workouts/places.ts`, valable dès 3 machines : machine déjà faite, sinon exercice courant, machines et poulies d'abord) ; ajout de machine sans recherche : déjà faites, puis courantes, puis le reste ; 1RM jusqu'à 10 reps. Migration 0008 (ajouts seuls). Après déploiement : `db:migrate`
- À faire : test en salle réseau coupé, mise en production ; relire les 604 exercices restants ; zones 3D cou/faisceaux (modèle de Diane)

## Pour Hector (mise en production)
- VM : 956 Mo, Nginx 1.18 (vhosts par sous-domaine), Certbot, IP réelle Cloudflare déjà globale, autres projets en Docker, PM2 = forum (ne pas toucher). Détail et commandes : `deploy/README.md`.
- Déploiement : Docker Compose (db postgres:17 sur 127.0.0.1:5434, api en réseau hôte sur 127.0.0.1:3200), paquet construit sur le Mac (`deploy/paquet.sh`), `deploy/installer.sh` / `retirer.sh` sur la VM. Un seul process API (limites de connexion en mémoire).

## Décisions
- 2026-12-22 · Comptes créés par Maël, import free-exercise-db, Node/Express, Drizzle, calories+protéines en lot 2 · validé par Maël (via pilotage Claude, MAEL-462)
- 2026-12-22 · Port 5433 et colonnes en anglais · validé par Maël (via pilotage Claude, MAEL-466)
- 2026-12-22 · Paul : PR et « dernière fois » sur les séances terminées ; séries créées validées ; correction = supprimer puis refaire ; autre compte sur le téléphone = données locales effacées · validé par Maël (via pilotage Claude, MAEL-470)
- 2026-12-22 · Paul : un refus du serveur arrête la file sans rien supprimer (bouton Réessayer) ; page non JSON = panne, rejouée ; séance restée ouverte close à sa dernière série par la suivante ; date du téléphone dans le futur ramenée à maintenant · demandé par Maël (via pilotage Claude, MAEL-470)
- 2026-12-22 · Paul : 4 types de séance (Pecs/triceps = pecs+triceps ; Dos/biceps = dorsaux, trapèzes, lombaires, biceps, avant-bras ; Jambes ; Épaules/abdos), comptés par muscle principal et seulement avec une série validée hors échauffement ; égalité = même nombre de jours de repos ; 100 dernières séances lues ; catalogue complété jusqu'à 4 exercices ; suppression de séance en ligne seulement · validé par Maël (via pilotage Claude, MAEL-471)

- 2026-12-23 · Inscription ouverte, sans vérification d'email ni mot de passe oublié pour l'instant ; limite 5 comptes / h par IP + limite par jour, plafond `REGISTER_MAX_USERS` (100) ; argon2 limité pour tenir dans les 200 Mo de l'API · demandé par Maël (via pilotage Claude, MAEL-473)

- 2026-12-23 · Titre de l'accueil sans historique : « Quel groupe ? » (choix de Léa) ; espace insécable avant « ? » et « : » dans les textes affichés · demandé par Maël (via pilotage Claude, MAEL-473)

- 2026-12-23 · Lectures (GET) coupées à 10 s → page « Réessayer » ; envoi de série coupé = reste en file, même id ; inscription bloquée seulement hors ligne ; texte de repli dans index.html si le JS manque ; l'accueil attend la séance ouverte du serveur avant d'afficher le programme · demandé par Maël (via pilotage Claude, MAEL-473)
- 2026-12-24 · Guide d'entraînement (`docs/entrainement/guide.md`) : reprise après 4 semaines ; drop set = 1 série, PR sur le 1er palier ; `increment_kg` facultatif sur la fiche ; 1RM estimé jusqu'à 10 reps ; aucune donnée de santé, d'âge ni de douleur (phrase fixe au profil et à l'inscription) ; niveau déclaré par l'utilisateur (ticket 15) ; nombre de machines choisi par l'utilisateur ; R3/R4 = ligne discrète non bloquante · validé par Maël (via pilotage Claude, MAEL-476)
## À valider
- 2026-12-22 · Paul : catalogue sans étirements ni cardio ; filtre muscle = muscle principal seul ; ordre machines perso > français > anglais (« middle back » et cou : revus en MAEL-475)
- 2026-12-22 · Paul (proposition hors ligne, rien de codé) : garder le dernier `/api/me` réussi (localStorage, sans donnée sensible) ; RequireAuth laisse passer sur NetworkError si un utilisateur est en cache, et ne renvoie vers /login que sur un vrai 401. Le service worker met en cache le shell de l'app ; la séance en cours vit en IndexedDB et se synchronise au retour du réseau
- 2026-12-22 · Paul : icône/couleurs PWA provisoires en attendant Léa
- 2026-12-22 · Paul : session 30 jours fixe ; 5 échecs/email et 20/IP par 15 min ; mot de passe 12 caractères min. ; suppression de compte via `deleteUser` (restrict gardé sur workout_exercises)
- 2026-12-23 · Paul : la raison de la proposition ne dit plus « complément de … » (le départage par complément reste appliqué) ; modèle 3D importé par Vite (nom à empreinte)

- 2026-12-23 · Paul (design) : séance un exercice à la fois, « Ensuite » passe au suivant ; abandon de séance dans la feuille Terminer ; suppression de série sans confirmation, « Annuler » 5 s ; « Changer » sur l'accueil ouvre les autres groupes et la séance libre ; h1 du profil « Profil » (pas de prénom en base) ; « PR battu » sur la dernière séance (le serveur ne compte pas les PR) ; fiche : 1RM estimé et ligne matériel / nom anglais en plus de la maquette ; liste de l'historique sans durée (dans le détail)
- 2026-12-23 · Paul : repos au choix 24/36/48/72/96 h (API : 0 à 168) ; première fois sur un exercice = pas un PR dans l'historique ; séance sans série = « Séance libre » ; suppression : 5 mauvais mots de passe / 15 min par compte, puis 429

- 2026-12-23 · Paul : deux appuis sur Valider à moins de 500 ms = une série (rebond), au-delà chacun compte ; bouton jamais grisé, heure de la dernière série gardée hors du formulaire (remonté après chaque série), oubliée après un échec d'écriture pour revalider tout de suite (consigne h, corrigée par le pilote) ; aucune animation sur un retour du navigateur, sauf s'il dit ne pas l'avoir animé lui-même (`hasUAVisualTransition`)
- 2026-12-23 · Paul : la navigation basse reste immobile pendant les changements d'écran (seul le contenu bouge) ; une feuille fermée est retirée tout de suite, une copie inerte joue la descente ; gabarit de l'accueil = dernière proposition reçue
- 2026-12-23 · Paul : le détail d'une séance n'est pas encore repris sur `seance-detail.html` (écarts visibles sur les planches de chargement)
- 2026-12-23 · Paul : inscription — 20 essais / 15 min par IP en plus (freine le test d'emails déjà pris), `REGISTER_MAX_PER_DAY` = 20 par défaut, champ piège `site`, email pris = 409 « Connecte-toi » ; argon2 : 2 hachages ou vérifications à la fois (38 Mio), 32 en attente puis 503 (connexion comprise)

- 2026-12-23 · Paul (MAEL-475) : PR poids du corps = lest le plus lourd puis reps ; 0 kg = sans lest ; traction assistée laissée en charge en attendant une règle ; source atlas UW (ExRx refuse la lecture automatique) ; middle back → trapèzes, groupe Cou (16 groupes), rowing = grand dorsal + trapèzes ; faisceaux pecs haut/milieu/bas (milieu/bas déduit), épaule avant/milieu/arrière, dos largeur/épaisseur, rien pour bras et jambes

- 2026-12-24 · Paul (MAEL-477) : « Plus » = un cran si ≤ 10 % de la charge, sinon +1 rep ; cran = plus petit écart déjà saisi (pas encore `increment_kg`) ; « Moins » = l'inverse ; scores « dernière fois » = dernière séance terminée sur chaque machine ; « Garder dans Mes séances » dans la feuille Terminer (le bilan du ticket 14 le reprendra) ; pictos sur 25 exercices relus, haltère neutre ailleurs ; ordre polyarticulaires d'abord (R8) pas codé, faute de donnée poly/mono
- 2026-12-24 · Paul (MAEL-477, 2e passage) : places de la séance proposée = choix produit appuyé sur R8 et les faisceaux (guide) ; listes d'exercices courants choisies à la main parmi le ticket 11 ; avant-bras et lombaires seulement s'ils sont déjà faits

## Prochaine étape
Mise en ligne groupée (Claude construit le paquet, Maël l'installe) ; tickets 10 à 15 en attente du signal du pilote ; vraie séance en salle (réseau coupé) et revue sécurité (étape 9).
