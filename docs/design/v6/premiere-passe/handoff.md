# v6 : tablette et PC, le téléphone d'abord

Léa, MAEL-482, 27 décembre 2026. Base : le parcours par étapes (`parcours-etapes.patch` appliqué sur `main` f7784ea), lancé en local avec les données de `docs/integration/outils/seed.mjs`. Les maquettes sont des copies figées des vrais écrans, pas des anciennes maquettes. À valider par Maël.

Règle de départ : **sous 700 px de large, rien ne change**, sauf trois défauts du téléphone corrigés à part (section « Corrections du téléphone »). Vérifié au pixel : à 390 × 844, 16 écrans sur 18 sont identiques avec et sans `v6.css` ; les deux autres (catalogue, profil) changent aussi entre deux captures sans v6 (images et heure de version).

## Fichiers

| Fichier | Rôle |
|---|---|
| `v6.css` | Toute la v6, sur les noms de classes de l'app. À porter dans `front/src/styles/` (voir « Intégration ») |
| `*.html` | Un écran par fichier, à ouvrir et redimensionner : `accueil`, `groupe`, `nombre`, `programme`, `machine`, `serie`, `repos`, `bilan`, `mes-seances`, `exercices`, `fiche`, `historique`, `historique-detail`, `profil`, `poids`, `connexion`, `feuille-machines`, `feuille-terminer` ; `?theme=sombre` ou `clair` |
| `exercices-duo.html`, `historique-duo.html` | Liste et détail côte à côte (1280 px et plus) |
| `lancement.html`, `lancement-fragment.html` | Ouverture corrigée en grand ; le fragment remplace le bloc de `front/index.html`. `?t=200` fige l'animation à 200 ms |
| `app.css`, `maquette.js` | Copie de la feuille de l'app, trame et thème pour les maquettes. Ne vont pas dans `front/` |
| `planche.html` / `.png` | Résumé : 5 paliers × 5 écrans, deux thèmes, corrections et ouverture |
| `captures/` | Chaque écran à 390, 768, 820, 1024, 1180, 1440 et 844 × 390, sombre et clair ; duos à 1280 et 1440 ; `avant/` pour les comparaisons |
| `outils/captures.mjs`, `outils/maquettes.mjs` | Refaire les captures (v6.css injecté dans l'app) et les maquettes |

Les maquettes et les captures en grand gardent le corps 3D de l'app ; dans les `.html` autonomes, c'est le corps 2D de secours (même place).

## Paliers

| Palier | Media query | Largeurs testées | Mise en page |
|---|---|---|---|
| Téléphone | moins de 700 px | 360, 390 | Inchangé. Barre du bas validée |
| T · tablette portrait | `(min-width: 700px) and (max-width: 1023.98px) and (min-height: 501px)` | 768 × 1024, 820 × 1180 | Colonne de 640 px centrée ; aplat, trame et barre du bas jusqu'aux bords ; tailles agrandies |
| L · large | `(min-width: 1024px)` | 1024 × 768, 1180 × 820, 1440 × 900 | Rail à gauche ; écran en deux : la question dans le rouge à gauche, la réponse à droite |
| P · téléphone paysage | `(min-width: 700px) and (max-height: 500px) and (orientation: landscape)` | 844 × 390 | Comme L, en serré. La série tient sans défiler (page de 390 px pile) |
| D · duo | `(min-width: 1280px)` | 1280 × 800, 1440 × 900 | Exercices et historique : liste et détail côte à côte |

L et P partagent un seul bloc : `@media (min-width: 1024px), (min-width: 700px) and (max-height: 500px) and (orientation: landscape)` ; P ajoute ses réglages serrés après. Un téléphone de moins de 700 px en paysage (iPhone SE, 667 × 375) reste en mise en page téléphone, comme le veut la règle de départ.

Commun dès 700 px : fenêtres centrées, survol et focus (plus bas).

## Valeurs

Nouveaux jetons (à mettre dans `tokens.scss`) :

| Jeton | Sombre | Clair | Rôle |
|---|---|---|---|
| `--c-survol` | `#3a3330` | `#dcd7d3` | Fond au survol des boutons gris et des lignes. Encre dessus 11,1:1 / 12,6:1, encre-2 7,4:1 / 5,6:1 |
| `--c-rouge-survol` | `#b51d15` | `#a8141a` | Rouge au survol. Blanc dessus 6,7:1 / 7,6:1 |
| `--rail` | 88 px (80 en P) | | Largeur du rail |
| `--mesure` | 680 px | | Largeur maximale du contenu d'une colonne |
| `--gouttiere` | 24 px | | Marge ajoutée aux 16 px de l'app sur les écrans à en-tête court |

Grilles :

| Écran | T (768–1023) | L (1024 et plus) | P (844 × 390) |
|---|---|---|---|
| Écrans à étapes (`.ecran-etape` : groupe, nombre, programme, Mes séances, bilan, inscription, bienvenue) | Colonne 640 ; h1 3,25 rem ; corps des cartes `clamp(150px, 20dvh, 240px)` ; chiffres 5 rem | `grid-template-columns: minmax(300px, 5fr) minmax(0, 7fr)`. En-tête collant, 100 dvh, aplat jusqu'à 28 px du bas puis trame ; h1 en bas du panneau, `clamp(3rem, 4.4vw, 4.75rem)`, marge 0 32 64. Contenu centré verticalement, largeur max `--mesure + 96`, marges 64 48 32 ; bouton en bas de la colonne de droite | Colonnes 2fr / 3fr ; h1 2,5 rem ; groupe et nombre sur 4 colonnes ; marges 16 24 |
| Séance (`.ecran-seance` : machine, série, repos) | h1 2,75 rem ; repères 2,25 rem ; kg/reps 5 rem, `clamp(96px, 13dvh, 140px)` ; repos 8 rem | Mêmes colonnes. Gauche : barre (pause, séance, Terminer), nom de la machine en bas `clamp(2.75rem, 4vw, 4.25rem)`, « 1 sur 4 », barres d'avancement. Droite : la phase, largeur max `--mesure + 64`, marge haute 40. Repères arrondis 12 px, chiffres 2,5 rem ; kg/reps 5,5 rem, `clamp(96px, 16dvh, 150px)` ; repos `clamp(6rem, 12dvh, 10rem)` | − valeur + sur une ligne de 64 px ; repères 1,75 rem ; image de la machine 92 px |
| Accueil | Scène `--rouge: 260px + haut`, h1 3,5 rem ; cartes 92 px | `minmax(0, 6fr) minmax(360px, 5fr)`. Scène collante 100 dvh, aplat jusqu'à 120 px du bas, h1 `clamp(3rem, 4.6vw, 5rem)` ; trois choix centrés, 104 px de haut, largeur max 600 | Colonnes 1fr / 1fr ; choix 76 px |
| Connexion | Nom 6 rem | `1fr / minmax(380px, 1fr)`. « Sport-Suivi » `clamp(5rem, 9vw, 9rem)` en bas à gauche du rouge ; formulaire et bouton centrés, largeur max 480 | Nom 4,5 rem |
| Fiche machine | Scène 600 px de haut, h1 3,25 rem (2,25 rem pour les noms longs) | `minmax(0, 11fr) minmax(0, 9fr)`, rangées `repeat(7, auto) minmax(0, 1fr)` (sinon la page dépasse de 98 px). Gauche : la scène du téléphone en grand, collante, 100 dvh : corps 3D sur 56 % de la largeur, nom et muscles à droite, même trame (`TRAME_FICHE` inchangée). Droite : dernière fois et PR (3,5 rem), note, cran, historique, bouton | Scène `44dvh` ; h1 2 rem |
| Exercices | | Recherche 560 px max ; filtres sur plusieurs lignes ; liste sur 2 colonnes (`.liste ul`), écart 40 | |
| Historique | | Mois à gauche (300–380 px, collant), séances à droite | |
| Profil | | Blocs sur 2 colonnes, écart 40, largeur max 1040 | |
| Poids | | Saisie à gauche (280–340 px), courbe et pesées à droite | |
| Duo (1280 et plus) | | `.duo` : `minmax(360px, 400px) minmax(0, 1fr)`. Liste collante, 100 dvh, défilement propre, filet à droite, filtres sur une ligne qui défile ; ligne choisie : fond `--c-surface-2` et trait rouge de 4 px à gauche. Détail : l'écran complet (la fiche garde ses deux moitiés), sans flèche de retour | |

Rail (L et P) : la barre du bas en `position: fixed` à gauche, mêmes 4 entrées et même ordre. Entrées de 72 px (56 en P), rayon 10, entrée active sur `--c-surface-2`, icône rouge comme sur le téléphone. Filet `--c-filet` à droite. `.app:has(.nav-bas)` réserve la place ; pendant la séance et sur les écrans à étapes, pas de rail, comme pas de barre sur le téléphone. Encoche en paysage : le rail et le panneau rouge prennent `env(safe-area-inset-left)`, la colonne de droite `env(safe-area-inset-right)`.

Fenêtres : dès 700 px, `.voile` centre `.feuille` (max 480 × `min(88dvh, 720px)`, rayon 16, marges 12 20 20). Entrée `v6-fenetre` (opacité + 16 px + échelle 0,98, durée `--m-feuille-in`), sortie en fondu ; mouvement réduit : fondu 120 ms. Même composant `Feuille`, même focus, Échap et voile ferment comme avant.

## Souris et clavier

- Survol, seulement avec `(hover: hover) and (pointer: fine)` : boutons gris et cartes → `--c-survol` ; boutons rouges → `--c-rouge-survol` ; lignes de liste (catalogue, historique, profil, choix) → `--c-survol`, le fond déborde de 12 px de chaque côté sans décaler le texte ; liens → soulignement de 3 px ; rail → encre. Transition 120 ms sur la couleur seulement.
- Focus : l'anneau actuel (3 px `--c-focus`). 3 px d'écart sur les cartes ; à l'intérieur sur les lignes et le rail. Sur le rouge en clair, l'anneau sombre fait 3,1:1, suffisant.
- **Entrée valide la série** : déjà vrai quand le focus est dans kg ou reps (formulaire). À ajouter : à l'arrivée sur une phase, le focus est sur `body` (relevé dans l'app) et Entrée ne fait rien. Dans `WorkoutPage`, écouter `keydown` sur `document` : `Enter`, sans `isComposing`, quand `document.activeElement` est `body` ou le `h1` → bouton principal de la phase (« C'est parti », « Valider », « Série 2 »), avec la même garde de rebond de 500 ms. Ne rien faire si une fenêtre est ouverte. Mettre `aria-keyshortcuts="Enter"` sur ces trois boutons. Aucun libellé « Entrée » à l'écran.
- Échap ferme les fenêtres (déjà fait).

## Structure (JSX), peu de chose

1. **Duo** (`/exercices`, `/historique`, 1280 px et plus) : une route parente qui rend `<div class="duo"><div class="duo__liste">…</div><div class="duo__detail"><Outlet/></div></div>` quand `matchMedia('(min-width: 1280px)')` est vrai, sinon la liste ou le détail seuls comme aujourd'hui (le téléphone ne rend rien de plus). La navigation n'est rendue qu'une fois (celle du détail). Liens de la liste en `NavLink` pour `aria-current="page"`. Sans machine choisie, `/exercices` ouvre la première de « Déjà faits » (`replace`), sinon la première de la liste ; `/historique` ouvre la dernière séance. Pas de moitié vide.
2. **Ouverture** : remplacer le bloc par `lancement-fragment.html`, puis `npm run check:csp` (l'empreinte du style change).
3. **Manifeste PWA** : `orientation: 'portrait'` → `'any'`, sinon l'app installée reste bloquée en portrait sur Android et les paliers paysage n'existent pas.
4. **C3** : voir plus bas.

Rien d'autre : la trame se redessine déjà à chaque changement de taille, les réglages de trame ne changent pas.

## Intégration et poids

- `v6.css` minifié : 18,5 Kio, 4,1 Kio en gzip. Pour ne rien ajouter au premier chargement du téléphone : en faire `front/src/styles/large.scss`, chargé par `<link rel="stylesheet" href="/src/styles/large.scss" media="(min-width: 700px)">` dans `index.html` (Vite compile les feuilles liées dans `index.html` ; vérifier au build que `media` reste sur la balise). Le navigateur ne le charge qu'en basse priorité et ne bloque pas l'affichage quand la condition est fausse ; le service worker le met en cache ensuite, pour le hors ligne.
- Les corrections C1 et C2 vont dans `ecrans/_seance.scss` (elles concernent le téléphone).
- Ouverture : 643 octets de plus dans `index.html` (environ 250 en gzip). Aucune image, police ni bibliothèque en plus.

## Ouverture animée

Vérifiée à 1440 × 900, 1024 × 768, 844 × 390 et 390 × 844, figée à 200, 450 et 620 ms. Défaut en grand : la frange de points (480 × 150, `preserveAspectRatio="xMidYMin slice"`) est agrandie pour remplir la largeur, trois fois à 1440 px. On ne voit plus que le haut de la frange, en gros points, une ligne au lieu d'une dissolution. Correction : dès 700 px, la frange garde sa taille et se répète (motif de 960 px, la frange puis son reflet, donc sans raccord). Sous 700 px, l'ancien tracé est gardé : captures identiques au pixel à 390 × 844. L'haltère (148 px, centrée) va bien partout, paysage compris.

## Corrections du téléphone (à part)

| | Défaut | Correction | Où |
|---|---|---|---|
| C1 | Série, écran court (360 × 640, iPhone SE et ses barres) : la ligne « Série 1 la dernière fois » passe sous le bouton Valider | Sous 700 px de haut : repères 1,5 rem et marges réduites, kg/reps `clamp(56px, 11dvh, 120px)`, − / + 52 px, nom de la machine 1,75 rem. Tout tient au-dessus de Valider | `v6.css`, dernier bloc → `_seance.scss` |
| C2 | Machine, même écran : « Progressif · Constant · Dégressif » cachés sous « Passer à / C'est parti » | Même bloc : image 96 px, boutons 56 px | idem |
| C3 | Fiche à 360 px : « Faisceaux : … » s'entasse dans la colonne étroite à côté du corps, jusqu'à toucher les repères | Le texte rejoint la note sous les repères : « Machine · Faisceaux : Pectoraux milieu, Épaule avant (secondaire) ». Vaut pour toutes les largeurs | `ExercisePage.tsx` (déplacer le `<p>`), déjà fait dans `fiche.html` et les captures |

Vu et laissé : une séance de moins d'une minute affiche « 0 minute » au bilan (cas de test, pas un vrai usage).

## Contrôle anti-look IA (Design Slop Cop), écran par écran

Questions posées à chaque écran : dégradé ou texte en dégradé ? Inter ou Roboto ? Hero centré + 3 cartes ? Même rayon et même ombre partout ? Verre, lueur, emoji ? Ambiance « 2ᵉ vague » ? Contenu inventé ? Sans le nom, reconnaît-on l'app ?

| Écran | Résultat |
|---|---|
| Accueil | Rien à corriger. Scène asymétrique (corps à gauche, question en bas à droite du rouge), trois choix à droite et non trois cartes sous un hero centré |
| Groupe, nombre, programme, Mes séances, bilan | Rien à corriger. La place sert à agrandir la question et les cibles ; aucune ligne de texte ajoutée |
| Machine, série, repos | Rien à corriger. Chiffres agrandis, aucun compteur animé, aucune lueur |
| Fiche | Rien à corriger. Le corps 3D garde la moitié gauche ; trame et ombre des pieds d'origine |
| Exercices, historique, duos | Rien à corriger. Une seule marque de sélection (trait rouge plein de 4 px, pas d'ombre portée) |
| Profil, poids, connexion | Rien à corriger |
| Fenêtres | Fond uni assombri comme avant, sans flou |

Recherche dans `v6.css` : aucun `gradient`, `blur`, `backdrop-filter` ni police ajoutée ; une seule `box-shadow`, l'encart de 4 px de la ligne choisie. Rayons hiérarchisés : 8 (boutons, champs), 10 (rail), 12 (cartes, repères), 16 (fenêtres). Chiffres : uniquement ceux du compte de test de `seed.mjs` (séances de décembre), aucun ajouté dans les maquettes.

**Choix anti-générique** : Barlow et Barlow Condensed gardées, rouge #d42219 seul accent, fond plat et trame de points. En grand, l'écran se partage en deux, la question dans le rouge et la réponse à côté : c'est l'en-tête rouge du téléphone qui devient un panneau, pas une mise en page de tableau de bord.

## Décisions prises (Maël dort, à valider)

1. Rail dès 1024 px **et** en paysage téléphone (la hauteur y manque pour une barre en bas) ; barre du bas en tablette portrait.
2. Écran en deux (question à gauche, réponse à droite) pour les étapes, la séance, l'accueil, la connexion et la fiche.
3. Duo à partir de 1280 px seulement : à 1024–1279, la fiche en deux moitiés ne tient pas à côté d'une liste ; on y garde un écran à la fois, comme sur le téléphone.
4. Duo sans élément choisi : on ouvre la dernière machine faite et la dernière séance plutôt qu'une moitié vide.
5. Paysage sous 700 px de large non traité (règle de départ).
6. `large.css` à part, chargé avec `media`, pour un premier chargement du téléphone inchangé.
7. Manifeste en `orientation: 'any'`.
