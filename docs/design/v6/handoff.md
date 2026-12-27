# v6 : retouches de `_grands-ecrans.scss` (MAEL-482)

Base : `grands-ecrans.patch` appliqué sur main `e516095`. Un seul fichier change : `front/src/styles/_grands-ecrans.scss`. CSS seulement, aucune image, police ni bibliothèque en plus.

Toutes les retouches sont aussi dans `retouches.patch`, à appliquer après `grands-ecrans.patch` : `git apply docs/design/v6/retouches.patch`. Les tableaux servent à relire ou à n'en prendre qu'une partie.

Vue d'ensemble : `planche-avant-apres.png`. Détail par retouche : `captures/`.

Les trois requêtes média du fichier ne bougent pas : `$large` (700 px et plus), `$pc` (1000 px et plus), `$couche` (téléphone couché). « — » : la règle n'existe pas encore dans le fichier, elle est à ajouter dans le bloc indiqué.

## 1. Séance : remplir la hauteur (important)

Captures : `captures/r1-seance.png`

Le contenu restait collé en haut et le bouton flottait aux deux tiers de l'écran, avec un grand vide dessous. L'écran regardé de loin entre deux séries doit être le plus lisible : la place va aux chiffres, et le bouton revient en bas, comme sur le téléphone.

### `$large`

| Sélecteur | Actuel | Nouveau | Raison |
|---|---|---|---|
| `.ecran-seance .exercice` | `flex: none; min-height: 56dvh` | retirer le sélecteur de la règle (le `flex: 1` d'origine revient) | la séance prend toute la hauteur |
| `.ecran-seance .exercice .reglage input` | `height: clamp(96px, 16dvh, 150px)` ; `font-size: 5.5rem` | `height: clamp(96px, calc(100dvh - 640px), 340px)` ; `font-size: clamp(5.5rem, 15dvh, 7.5rem)` | 640 px = tout ce qui entoure les cases ; « 122,5 » tient dans la case à 768 px |
| `.ecran-seance .exercice .reglage button` | — (72 px au plus) | `height: clamp(64px, 11dvh, 120px); font-size: 2.75rem` | − et + suivent la taille des chiffres |
| `.ecran-seance .repos` | `padding-top: 28px` | `flex: 1 0 auto; align-content: center; padding: 16px` | le temps au milieu de la place libre |
| `.ecran-seance .repos b` | `font-size: 8rem` | `font-size: clamp(8rem, 26dvh, 17rem); line-height: .9` | lisible tablette posée à côté du banc |
| `.ecran-seance .presentation` | `padding: 24px 16px` | ajouter `flex: 1 0 auto` | l'image prend la place libre |
| `.ecran-seance .presentation .picto` | `clamp(150px, 26dvh, 250px)` (largeur et hauteur) | `clamp(150px, calc(100dvh - 590px), 400px)` | idem, sans pousser les boutons hors de l'écran à 1024 × 768 |
| `.ecran-seance .reperes`, `.ecran-seance .record` | — | `margin: 0 16px; border-radius: 10px; overflow: hidden` | bord à bord sur téléphone, ces blocs dépassaient de 16 px de la colonne |
| `.ecran-seance .repere p` | `2.25rem` | `2.75rem` | suit l'échelle |
| `.ecran-seance .bas-phase .bas__action`, `.ecran-seance .saisie-form .bas__action` | — | `padding-bottom: max(var(--sure-bas), 32px)` | le bouton ne colle pas au bord |

### `$pc`

| Sélecteur | Actuel | Nouveau | Raison |
|---|---|---|---|
| `.app:not(:has(.nav-bas)):has(.ecran-etape, .ecran-seance)` | — (640 px) | `max-width: 800px` | cases plus larges, même colonne du choix du groupe à la fin de la séance |
| `.ecran-seance .exercice .reglage input` | — | `font-size: clamp(5.5rem, 15dvh, 9.5rem)` | les cases sont plus larges qu'en tablette |

## 2. Une question par écran : le rouge prend la place libre (important)

Captures : `captures/r2-une-question.png`

Groupe, nombre, programme, bilan, Mes séances et bienvenue avaient le même vide en bas. L'en-tête rouge grandit, la question descend et le tout se tient au milieu.

| Bloc | Sélecteur | Actuel | Nouveau | Raison |
|---|---|---|---|---|
| `$large` | `.ecran-etape .tete` | `--rouge: #{rouge(178px)}` | `--rouge: clamp(178px, 30dvh, 340px)` | l'en-tête suit la hauteur |
| `$large` | `.ecran-etape:has(.carte) .tete` | — | `--rouge: 178px` | bilan, muscles travaillés : la carte du corps a besoin de la hauteur |
| `$large` | `.ecran-etape .tete h1` | `padding-top: 18px` ; `3.25rem` | `padding-top: calc(var(--rouge) - 134px)` ; `4rem` | question posée au bas du rouge |
| `$large` | `.ecran-etape .etape` | `min-height: 56dvh` | `min-height: 34dvh` | le bouton se rapproche du contenu |
| `$large` | `.carte-groupe` | `padding: 24px 12px` | `padding: 18px 12px` | les quatre cartes tiennent à 768 × 1024 |
| `$large` | `.carte-groupe .corps` | `clamp(140px, 22dvh, 230px)` | `clamp(140px, 18dvh, 210px)` | idem |
| `$large` | `.ecran-bilan .bilan__chiffres dd` | — (3rem) | `4.5rem` | suit l'échelle |
| `$pc` | `.cartes` | — (2 colonnes) | `grid-template-columns: repeat(4, minmax(0, 1fr))` | quatre réponses sur une ligne, comme en téléphone couché |
| `$pc` | `.carte-groupe .corps` | — | `height: clamp(150px, 26dvh, 250px)` | une seule rangée : les corps peuvent grandir |
| `$pc` | `.carte-groupe b` | — (1.75rem) | `1.5rem` | « Épaules / abdos » sur une ligne |
| `$pc` | `.carte-nombre` | — | `min-height: 30dvh` | suit la hauteur |

## 3. Historique sur PC (important)

Captures : `captures/r3-historique.png`

Le mois occupait 420 px, avec des points de téléphone, et la moitié basse de l'écran restait vide. Mêmes données, en plus grand ; rien n'est ajouté. Tout est dans `$pc`.

| Sélecteur | Actuel | Nouveau |
|---|---|---|
| `.ecran-historique .page` | `minmax(0, 420px) minmax(0, 1fr)` ; `gap: 0 40px` | `repeat(2, minmax(0, 1fr))` ; `gap: 0 48px` ; `padding-top: 16px` |
| `.ecran-historique .mois h2` | — (1.375rem) | `2rem` |
| `.ecran-historique .grille abbr` | — (.8125rem) | `1rem` |
| `.ecran-historique .grille span` | `52px` | `height: clamp(52px, 10dvh, 92px)` |
| `.ecran-historique .grille i` | — (3 px) | `5px` × `5px` |
| `.ecran-historique .grille span.s i` | — (16 px) | `28px` × `28px` |
| `.ecran-historique .grille span.auj:not(.s) i` | — (8 px) | `14px` × `14px` |
| `.ecran-historique .seances a` | — (68 px, 64 px de haut) | `grid-template-columns: 88px 1fr auto; min-height: clamp(64px, 10dvh, 92px); font-size: 1.25rem` |
| `.ecran-historique .seances time` | — (1.375rem) | `2rem` |
| `.ecran-historique .seances time small` | — (.8125rem) | `.9375rem` |

Les lignes de la liste et les semaines du mois ont la même hauteur (`10dvh`).

## 4. Fiche machine en trois colonnes (important)

Captures : `captures/r4-fiche.png`

Les trois colonnes sont bonnes, je les garde. Trois défauts : la page défilait 140 px de vide à 1440 × 900 ; « Glisse pour tourner » et les faisceaux étaient tout en bas, coupés ; la dernière fois et le PR restaient à leur taille de téléphone. Tout est dans `$pc`, sous `.ecran-fiche`.

| Sélecteur | Actuel | Nouveau | Raison |
|---|---|---|---|
| `.ecran-fiche` | `58fr 42fr` ; lignes `repeat(4, auto) 1fr` | `56fr 44fr` ; lignes `repeat(4, auto) minmax(0, 1fr)` | `minmax(0, …)` supprime le vide : 900 px au lieu de 1040 à 1440 |
| `.fiche`, `.fiche--long` | `32fr 26fr 42fr` | `34fr 22fr 44fr` ; ajouter `grid-template-rows: auto auto auto 1fr` | la place va au corps et aux chiffres |
| `.corps3d` | `width: 32%; bottom: 5dvh` | `width: 34%; bottom: auto; height: 90dvh` | le corps entier reste dans l'écran, même si la page est plus longue |
| `.fiche .infos .muscles` | — | `margin-top: 36px` | aligné avec les chiffres |
| `.muscles button` | — (1.75rem) | `2rem` | suit l'échelle |
| `.touche` | — | `align-self: start; margin-top: 28px` | sous les muscles, plus au bas de la page |
| `.fiche__faisceaux` | — | `grid-row: 4; align-self: start` | idem |
| `.perf`, `.fiche__alerte` | `margin: calc(184px + 48px) 16px 0 0` | `margin: calc(184px + 16px) 16px 0 0` | rapproche les chiffres du titre |
| `.perf__bloc` | — | `padding: 14px 20px 15px` | |
| `.perf__val` | — (2.5rem) | `4rem` | la dernière fois et le PR sont ce qu'on vient lire |

À 1024 × 768 et 1180 × 820, la page fait 894 px : le bouton reste collé en bas et l'historique défile derrière lui, comme sur le téléphone.

## 5. Connexion et inscription (moyen)

Captures : `captures/r5-connexion.png`. Tout est dans `$large`.

| Sélecteur | Actuel | Nouveau | Raison |
|---|---|---|---|
| `.ecran-connexion .connexion__form` | `min-height: 44dvh` | retirer `min-height`, ajouter `padding-bottom: 16px` | le bouton suit les champs au lieu d'en être séparé par un trou |
| `.ecran-connexion:not(.ecran-inscription) .marque` | — | `--rouge: 40dvh; height: calc(var(--rouge) + 100px)` | le nom de l'app porte l'écran |
| `.ecran-connexion:not(.ecran-inscription) .marque h1` | `5rem` | `7rem` ; `padding-top: calc(var(--rouge) - 210px)` | « Suivi » mordait sur la trame |
| `.ecran-inscription .marque` | — | `--rouge: clamp(156px, 25dvh, 320px); height: calc(var(--rouge) + 72px)` | même famille, plus court ; tient à 1024 × 768 |
| `.ecran-inscription .marque h1` | — | `padding-top: calc(var(--rouge) - 139px); font-size: 4rem` | |

## 6. Accueil (moyen)

Captures : `captures/r6-accueil.png`. L'équilibre était déjà bon : les trois choix descendent maintenant presque jusqu'aux pieds du corps.

| Bloc | Sélecteur | Actuel | Nouveau |
|---|---|---|---|
| `$pc` | `.ecran-accueil .scene h1` | `5rem` | `clamp(5rem, 6.4vw, 6.5rem)` |
| `$pc` | `.ecran-accueil .choix-carte` | `min-height: 96px` | `min-height: clamp(96px, 14dvh, 132px)` |
| `$pc` | `.ecran-accueil .choix-carte b` | `1.75rem` | `2rem` |
| `$large` | `.ecran-accueil .choix-carte` | — (80 px) | `min-height: clamp(80px, 10.5dvh, 124px)` |

## 7. Téléphone couché (moyen)

Captures : `captures/r7-telephone-couche.png`. Tout est dans `$couche`.

| Sélecteur | Actuel | Nouveau | Raison |
|---|---|---|---|
| `.ecran-accueil .scene .corps` | `bottom: 8px` (par le mixin) | `bottom: 56px` | la barre du bas (48 px) coupait les pieds |
| `.ecran-fiche .bas__action` | — | `margin-left: 56%; padding-left: 0; background: none` | le bouton passait en travers du corps |
| `.ecran-seance .repos` | — | `align-self: center` | |
| `.ecran-seance .repos b` | `5rem` | `7rem` | le temps se lit de loin |
| `.ecran-seance .record ~ .repos` | — | `padding: 6px 16px 0` | PR battu et temps tiennent dans 390 px |
| `.ecran-seance .record ~ .repos b` | — | `4.5rem` | idem |
| `.ecran-seance .reperes`, `.ecran-seance .record` | — | `margin: 0 16px; border-radius: 10px; overflow: hidden` | même correction qu'au point 1 |

## 8. Survol à la souris (moyen, accessibilité)

| Sélecteur | Actuel | Nouveau | Raison |
|---|---|---|---|
| boutons rouges `:hover` | `filter: brightness(1.1)` | `background: var(--c-rouge-survol)` | en sombre, le texte blanc tombait à 4,41:1 (4,5 demandé) ; maintenant 6,7:1 en sombre, 7,6:1 en clair |
| boutons et cartes gris `:hover` | `background: var(--c-filet)` | `background: var(--c-survol)` | écart de 1,04:1 en sombre avec le fond du bouton : on ne voyait rien |
| `:root, [data-theme="sombre"]` | — | `--c-survol: #3a3330; --c-rouge-survol: #b51d15` | |
| `[data-theme="clair"]` | — | `--c-survol: #dcd7d3; --c-rouge-survol: #a8141a` | |

## 9. Exercices sur PC (petit)

Captures : `captures/r9-exercices.png`. `$pc`, `.ecran-catalogue .filtres` : ajouter `flex-wrap: wrap; overflow: visible`. Une rangée qui défile de côté se manie mal à la souris, et les derniers muscles étaient cachés.

## Ce que je garde de chaque version

- **De la version codée** : la structure, les seuils 700 / 1000 px, la barre à gauche sur PC et en bas sur téléphone couché, l'accueil en deux colonnes, la fiche en trois, la série à 844 × 390.
- **De ma première passe** : les couleurs de survol, les repères arrondis dans la colonne, les filtres sur plusieurs lignes.
- **Abandonné** : l'écran coupé en deux pendant la séance (question à gauche, réponse à droite) et la liste à côté du détail. La version codée arrive au même confort avec moins de code. Ces maquettes restent dans `premiere-passe/`, pour mémoire : ne pas les intégrer.

## Vérifié

Dans l'app réelle, `retouches.patch` compilé (pas de CSS injecté).

- 768 × 1024, 820 × 1180, 1024 × 768, 1180 × 820, 1440 × 900 et 844 × 390, en sombre et en clair, 18 écrans à chaque fois. À 768, 1024, 1440 et 844, aucun défilement horizontal.
- Machine, série et repos tiennent sans défiler aux six tailles. PR battu, série 2 et séance en pause aussi, contrôlés à 768, 1024, 1440 et 844 × 390.
- À 844 × 390, défilent encore en hauteur : programme, muscles travaillés, inscription, fiche et les listes. Le bouton reste visible.
- Téléphone debout, 390 et 360 px : 72 captures avant / après, 69 identiques à l'octet, une au pixel près. Les deux autres (Profil à 360) ne diffèrent que par l'adresse du compte de test.
- Clavier : Entrée dans kg valide la série ; le contour de focus reste visible (3 px).
- « 122,5 » tient dans la case à 768 et à 1440.
- Poids du CSS : 12757 octets en gzip avant, 13241 après.

Non vérifié : vrais appareils (captures Chrome seulement), Safari, texte agrandi à 200 % sur grand écran.

## Design Slop Cop

Lancé sur les 18 écrans à 768, 1024, 1440 et 844 × 390, en sombre et en clair (144 passages). Deux alertes, laissées :

- `perma_dark_mode` (accueil, exercices, fiche, profil en sombre) : le thème sombre est un choix de Maël, le thème clair existe et suit le téléphone.
- `stat_banner_row` (repos) : l'outil prend « 0:01 », « 50 kg × 10 » et « Série 2 » pour une rangée de statistiques. Ce sont le temps, la série faite et le bouton.

**Choix anti-générique** : la place en plus agrandit ce qui sert (kg, temps de repos, points du mois) et le rouge, jamais un panneau ou un chiffre ajouté. Barlow, #d42219, fond plat et trame gardés.

## Hors de ce fichier, pour plus tard

- Ouverture animée au-delà de 700 px : la frange de points est agrandie trois fois à 1440 px. Correction prête dans `premiere-passe/lancement-fragment.html`, mais elle touche `index.html`.
- Fiche à 360 px : « Faisceaux : … » est serré à côté du corps. Il faudrait déplacer le texte dans `ExercisePage.tsx`.
