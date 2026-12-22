# Passation design : séance, accueil, connexion (v2)

Léa, MAEL-463. À utiliser seulement après validation de Mael. Décrit la piste A « Caoutchouc » ; la piste B « Carnet » est résumée à la fin. Tokens : `tokens.scss`. Les noms de classes sont des propositions BEM.

## Règles communes

- Colonne unique, `max-width: 480px` centrée. Le bureau affiche la même colonne.
- `<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">`. Zone du bas : `padding-bottom: max(env(safe-area-inset-bottom), 22px)`. La barre d'état et l'indicateur des maquettes sont dessinés pour les captures.
- Zones tactiles ≥ 48 px. Boutons − / + : 56 × 60 px. Action principale : 64 px.
- Champs ≥ 16 px (sinon iOS zoome). Poids : `inputmode="decimal"`, virgule acceptée. Reps : `inputmode="numeric" pattern="[0-9]*"`.
- Polices auto-hébergées : `@fontsource/barlow` (400, 500, 600) et `@fontsource/barlow-condensed` (500, 600, 700). Titres en 600, 700 seulement pour les chiffres de saisie.
- Icônes SVG trait 2 px, 24 px (Lucide : `x`, `check`, `plus`, `minus`, `triangle-alert`, `cloud-off`, `star`, `clock`, `house`, `dumbbell`, `list`, `user`, `eye`).
- Aucune barre de couleur sur un seul côté d'un bloc. États signalés par fond teinté + contour complet + icône + texte.
- Pas d'informations enchaînées par des « · » : colonnes ou lignes séparées.
- `prefers-reduced-motion: reduce` : pas d'échelle ni de translation, fondu de 120 ms au plus.

## Séance en cours (`/seance/:id`) — `seance.html`

Pas de navigation basse pendant la séance.

| Bloc | Classe | Comportement |
|---|---|---|
| En-tête | `.haut` | × quitte sans perdre la séance. Nom de la séance (texte, pas un titre). État d'envoi à droite : « Enregistré », « N en attente » (bleu), « N non envoyée » (jaune) |
| Onglets | `.exos` | Défilement horizontal, `aria-current="step"`, coche sur les exercices finis, + pour ajouter |
| Nom de l'exercice | `h1.exo__nom` | Seul titre de la zone |
| PR | `.pr-ligne` | Une ligne : « PR » + charge × reps à gauche, date à droite |
| Carnet | `table.carnet` | Colonnes Série / Aujourd'hui / date de la dernière fois. La colonne de droite donne la même série la dernière fois. Ligne en cours : « en cours ». Icône après la valeur du jour : coche, nuage barré (en attente), triangle (non envoyée), étoile (PR) |
| Saisie | `.actions > .saisie` | Collée en bas. « Série N » + manchon, bascule Échauffement (`role="switch"`), poids, reps |
| Valider | `.btn--action` | « Valider 60 kg × 8 ». Les champs gardent les mêmes valeurs ensuite : **une série identique = un seul appui** |

**Le manchon** (`svg.manchon`, `aria-hidden`) : un disque par série, posés en couleur encre, disque en cours en rouge. Nombre de disques = séries de la dernière fois, ou séries faites + 1 si on dépasse. Le texte « Série N » porte l'information pour les lecteurs d'écran.

Préremplissage : série 1 = première série de la dernière fois ; séries suivantes = la série qu'on vient de valider.

### États

| État | Ancre | Rendu |
|---|---|---|
| Vide | `#vide` | h1 « Aucun exercice », h2 « Tu fais souvent » : nom, dernière valeur, bouton +. Actions : « Ajouter ces 4 exercices », « Chercher dans le catalogue » |
| Chargement | `#chargement` | Squelettes dans la ligne PR et la colonne de droite. Champs utilisables avec la séance locale, Valider désactivé jusqu'aux repères (réactiver après 3 s) |
| Erreur | `#erreur` | Bandeau jaune teinté, contour complet, `role="alert"`, bouton Réessayer. Série marquée d'un triangle. La saisie continue |
| Hors connexion | `#hors-ligne` | Bandeau bleu teinté, contour complet, `role="status"`. Séries marquées du nuage barré. Disparaît au retour du réseau |
| PR battu | `#pr` | La ligne PR devient « Nouveau PR 67,5 kg × 5 », fond teinté rouge et contour rouge complet, ancienne valeur à droite, `role="status"`. Étoile sur la série. Animation : échelle 1,04 → 1 et fondu, 600 ms, `cubic-bezier(.2,.8,.2,1)` |

## Accueil (`/`) — `accueil.html`

- h1 : le groupe proposé (« Dos / biceps »), puis la raison avec l'icône horloge.
- Liste des exercices proposés : nom à gauche, dernière charge × reps à droite, « jamais fait » sinon. Pas de numéros.
- « Autre groupe » et « Modifier » : un appui chacun.
- h2 « Dernière séance » : groupe à gauche, quand à droite, PR du jour en dessous avec l'étoile.
- « Commencer » collé au-dessus de la navigation basse (Accueil, Exercices, Historique, Profil).

## Connexion (`/login`) — `connexion.html`

- Nom de l'app seul en haut, formulaire collé en bas.
- `autocomplete="username"` / `current-password`, bouton œil (`aria-pressed`).
- Erreur : bandeau jaune au-dessus des champs, sans dire lequel est faux, avec les essais restants.
- « Pas de compte ? Demande un accès à Mael. » tant que les inscriptions sont fermées.

## Piste B « Carnet » — `seance-carnet.html`

Palette Magnésie (claire). Pas d'onglets : toute la séance sur une page. Chaque exercice commence par un trait de 2 px couleur encre. Exercices finis : une ligne (nom, nombre de séries, coche). Exercice en cours : titre + PR à droite, puis le même carnet que la piste A, la ligne en cours sur fond blanc. Exercices à venir : nom et dernière valeur. PR battu : pastille « Nouveau PR » teintée à côté du titre, étoile sur la série. Même zone de saisie en bas.

## Choix anti-générique

Palette tirée des matières de la salle et du code couleur des disques ; police étroite de signalétique (Barlow Condensed) au lieu d'Inter ; écran séance construit comme un carnet de séries en colonnes, saisie au pouce ; le manchon de barre comme seul détail graphique. Détecteurs (Design Slop Cop, Impeccable) non lancés de mon côté : rien installé, contrôle refait par le pilote du projet.
