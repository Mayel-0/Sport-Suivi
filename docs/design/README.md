# Direction visuelle Sport-Suivi (v4)

Léa, MAEL-463, 22 décembre 2026. Base : la fiche machine 3D validée par Mael (en-tête rouge qui se dissout en trame de points, corps 3D à gauche, muscles à droite, dernière fois et PR en deux blocs, bouton et navigation en bas). Les autres écrans reprennent ce style, adapté à leur usage. Mael valide avant l'intégration.

Pour voir les maquettes : `python3 -m http.server 8791 --bind 127.0.0.1` dans ce dossier, puis http://127.0.0.1:8791/fiche-machine.html (la 3D ne marche pas en `file://`). `?theme=sombre` ou `?theme=clair` force un thème, sinon c'est le choix du profil, sinon celui du téléphone.

## Écrans

| Fichier | Écran | Paramètres de maquette |
|---|---|---|
| `fiche-machine.html` | Fiche machine | `?nom=long` (nom de 33 signes), `?secours=1` (corps 2D), `?etat=chargement` |
| `seance.html` | Séance en cours | v5 : `?etat=type`, `proche`, `degressif`, `objectif`, `pdc`, `pdc-lest`, `perso-vide`, `fin-liste`, `ajouter&groupe=dos` ; v4 : `?etat=pr`, `?etat=hors-ligne`, `?etat=envoi-arrete`, `?etat=echauffement`, `?etat=corriger`, `?etat=ajouter` |
| `accueil.html` | Accueil | `?etat=reprendre` (séance en pause), `?etat=choisir` (aucun historique), `?etat=chargement` |
| `connexion.html` | Connexion | `?etat=erreur` |
| `inscription.html` | Inscription (`/inscription`) | `?etat=vide`, `court`, `email-pris`, `tentatives`, `complet`, `hors-ligne`, `envoi` |
| `lancement.html` | Écran de lancement, avant React | `lancement-fragment.html` = le bloc à coller dans `front/index.html` |
| `seance-detail.html` | Détail d'une séance passée (`/historique/:id`) | `?etat=chargement` |
| `demo-mouvement.html` | Démonstration jouable des mouvements | `?vue=seance&pr=1`, `?vue=seance&feuille=1` ; bouton « Mouvement réduit » pour simuler le réglage |
| `catalogue.html` | Catalogue | `?etat=vide` (recherche sans résultat), `?etat=chargement` |
| `historique.html` | Historique | `?etat=vide` (aucune séance), `?etat=chargement` |
| `profil.html` | Profil | `?etat=supprimer`, `?etat=supprimer-erreur` ; le choix du thème est gardé pour toutes les maquettes ; section « Toi » (v5) |
| `depart.html` | Avant la séance (v5) | `?vue=proposee`, `?n=3…6`, `?vue=perso`, `?vue=mes`, `?vue=mes&etat=vide`, `?etat=refaire` |
| `bilan.html` | Bilan de fin de séance (v5) | `?etat=complement`, `?etat=sans-pr` |
| `bienvenue.html` | Questions après la création du compte (v5) | `?etat=rempli` |
| `pictos.html` | Planche des pictogrammes de machine (v5) | — |
| `v6/handoff.md` | Tablette, PC et téléphone couché (v6) : retouches de `_grands-ecrans.scss` | `v6/planche-avant-apres.png` ; `v6/premiere-passe/` = pistes abandonnées |

## Fichiers communs

| Fichier | Rôle |
|---|---|
| `v3.css` | Couleurs des deux thèmes, trame, boutons, navigation, corps 2D |
| `commun.js` | Choix du thème, fonction `trame()`, squelettes |
| `mouvement.css` | Toutes les animations, durées et courbes (détail dans `handoff.md`) |
| `tokens.scss` | Les mêmes valeurs pour `front/` |
| `fiche3d/` | Corps 3D : scène three.js, modèle `.glb`, crédits (`fiche3d/CREDITS.md`) |
| `illustrations/corps.js` | Corps 2D (secours et vignettes) |
| `captures/v4/` | Captures à 390 et 360 px, sombre et clair |
| `handoff.md` | Notes d'intégration pour `front/` |

## La trame

Une seule fonction, réglée écran par écran : où l'aplat rouge s'arrête (`--rouge`), jusqu'où descendent les points rouges (`portee`), points gris fins ou non, ombre sous les pieds ou non. Elle redessine au changement de thème et de taille.

## Fiche machine

- **Hauteur.** Sur les téléphones courants (hauteur 860 px ou moins), la scène passe de 468 à 412 px. À 390 × 844, deux lignes d'historique restent visibles au-dessus du bouton, une seule à 360 × 780. Le reste se lit en défilant, rien ne finit sous le bouton.
- **Nom long.** Au-delà de 20 signes, le titre passe à 1,625 rem et l'aplat rouge descend de 34 px. Pas de césure : un mot par ligne au pire (« Développé couché incliné haltères » tient en 3 lignes à 360 px).
- **Trame à droite.** Sur ces mêmes téléphones, la trame reste plus courte sous le texte pour ne pas passer sous « Principal ».
- **Corps 2D de secours.** Sans WebGL, ou si le modèle ne charge pas, le corps 2D prend la place du 3D, mêmes couleurs. Une vue à la fois : toucher « Triceps » montre le dos.
- **Modèle.** Chargé avec `fetch("fiche3d/corps.glb")` à l'ouverture, plus de base64.
- **Retiré de la référence.** Le bouton de thème et les crédits du bas de page : ils vont dans le profil.

## Séance en cours

- **Lisibilité d'abord.** Aplat rouge court (nom de l'exercice, rang dans la séance), une bande de trame étroite sans points gris, puis fond uni sous tous les chiffres. Pas de navigation basse pendant la séance : le pouce n'a que le bouton Valider en bas. Le chevron met la séance en pause et ramène à l'accueil, qui propose de la reprendre.
- **Un geste.** Les champs sont préremplis avec la série précédente : une touche sur « Valider 60 kg × 8 » suffit pour refaire la même. Le bouton affiche toujours ce qu'il va enregistrer.
- **Saisie.** Chiffres de 3 rem centrés dans leur champ, pavé numérique au toucher, − et + de 52 px sous chaque champ (2,5 kg et 1 rep). Aplats pleins, pas de contour gris.
- **Repères.** Dernière fois et PR en deux blocs, comme la fiche. Sous la saisie, la même série la dernière fois.
- **PR battu.** Les repères laissent la place à un aplat rouge « Nouveau PR » qui se dissout en trame, avec l'ancien PR dessous. La série porte une marque PR. Annonce pour lecteur d'écran.
- **Hors connexion.** Bandeau neutre avec icône ; les séries non envoyées portent « sur le téléphone ».
- **Envoi arrêté.** Bandeau jaune ambre, icône triangle, texte et bouton Réessayer. Jamais le rouge de marque pour une erreur.
- **Échauffement.** Une bascule de 48 px à côté du numéro de série. Activée, le titre devient « Échauffement » et la série ne compte ni dans la numérotation ni dans le PR. Les échauffements faits sont en plus petit, en encre secondaire.
- **Corriger ou supprimer.** Chaque série validée est un bouton de 48 px (crayon à droite). Il ouvre une feuille en bas : kg et reps, bascule échauffement, Enregistrer, Supprimer la série. Pas de confirmation à la suppression : un message « Série supprimée » avec Annuler, pendant 5 s, suffit (à confirmer avec Paul).
- **Ajouter un exercice.** Un bouton + de 56 × 48 px à droite de « Ensuite ». Il ouvre une feuille avec recherche et les exercices du groupe, avec la dernière performance.
- **Le geste principal ne change pas** : Valider reste le seul bouton rouge et le seul en bas.

## Accueil

- **Même scène que la fiche**, en 2D pour s'ouvrir tout de suite : le corps de face et de dos montre ce que la séance proposée travaille, le groupe est en titre dans le rouge, la raison juste dessous (« Pas travaillé depuis 6 jours ») et le nombre d’exercices (pas de durée : le serveur ne la calcule pas). Les corps sont calés en bas de leur zone, pieds sur l’ombre en points. « Changer » ouvre le choix du groupe en un geste.
- **Au programme** : les exercices proposés avec la dernière performance, « Première fois » sinon. Puis la dernière séance.
- **Séance en pause.** Elle remplace la proposition : même scène, « En pause, 2 exercices sur 5 », bouton « Reprendre la séance » à la place de « Commencer », « Terminer sans reprendre » à côté.

- **Sans historique** (`?etat=choisir`) : titre « Quel groupe ? » (2 lignes à 360 px, espace insécable avant le point d'interrogation), « Première séance » dessous, puis les 4 groupes en gros boutons. « Quel groupe aujourd'hui ? » prenait 4 lignes dans la colonne de 150 px. Règle pour les titres de la scène : 2 lignes au plus ; au-delà de 14 signes, passer à 1,75 rem comme les noms longs de la fiche.

## Connexion

- **Le moment de marque.** Le seul écran où la trame descend loin, sur toute la largeur, sous le nom de l'app en grand. Pas de logo à part : le nom et la trame suffisent.
- **Formulaire** sur fond uni, champs pleins de 56 px, « Voir » pour le mot de passe, bouton sous le pouce. L'espace vide au milieu laisse la place au clavier.
- **Erreur** : bandeau ambre avec icône au-dessus des champs, mot de passe vidé et relié au message (`aria-describedby`).

## Inscription

- **Même famille que la connexion**, aplat plus court : le formulaire a une ligne de plus. Titre « Créer un compte ».
- **Règle du mot de passe visible avant toute erreur**, sous le champ : « 12 caractères au moins », puis « 8/12 caractères, encore 4 » pendant la frappe, puis une coche. Jamais de rouge avant l'envoi. Champ `autocomplete="new-password"`, bouton Voir.
- **Ce qui est enregistré**, en une ligne : « Enregistré : ton email, tes séances et tes réglages. Tu peux tout supprimer depuis ton profil. »
- **Lien dans les deux sens**, sous le bouton, 48 px : « Pas encore de compte ? Créer un compte » sur la connexion, « Déjà un compte ? Se connecter » sur l'inscription. L'app s'ouvre toujours sur la connexion si l'on n'est pas connecté.
- **États** :
  - email déjà pris : bandeau ambre avec lien « Se connecter », champ email relié au message ;
  - trop de tentatives (429) : bandeau ambre « Réessaie dans 15 minutes », bouton indisponible ;
  - inscriptions complètes : bandeau ambre, champs en lecture seule, bouton indisponible ;
  - hors ligne : bandeau neutre, bouton indisponible ;
  - envoi en cours : « Création du compte » et trois points (immobiles si mouvement réduit), champs en lecture seule, `aria-busy`.
- **Bouton indisponible** : aplat neutre, texte lisible, `aria-disabled="true"` plutôt que `disabled` pour rester focalisable et annoncé.

## Écran de lancement

- **Ce que l'on voit** : l'aplat rouge et « Sport-Suivi » exactement à la place qu'ils ont sur la connexion, puis une trame légère qui ondule doucement (une vague d'opacité qui descend, cycle de 1,2 s). Les 5 premières rangées restent pleines : pas de bande sombre sous l'aplat. Aucun joint entre l'aplat et la trame, vérifié au pixel à x2 et x3. Quand la connexion arrive, rien ne bouge : seul le formulaire apparaît.
- **Technique** : HTML et CSS seuls, 4,9 Ko (1,5 Ko compressé). Trame en motifs SVG, une ligne de points par motif, sans la vague irrégulière de la version canvas.
- **Pas vu si l'app est prête en moins de 200 ms** : le bloc reste transparent 200 ms (`animation-delay`), puis apparaît en 160 ms.
- **Sortie** : classe `lancement--fin` (fondu 180 ms), puis retrait du nœud. Détails dans `handoff.md`.

## Squelettes (chargement)

- **Principe** : on affiche le vrai gabarit de l'écran avec des textes d'exemple, et chaque texte est masqué derrière une barre (une barre par ligne). Mêmes places et mêmes hauteurs que le contenu final : rien ne bouge à l'arrivée des données, seul le texte apparaît en fondu (opacity, 160 ms). Fonction `squelette()` dans `commun.js`.
- **Texte d'exemple jamais lu ni vu** : chaque signe devient une espace de chiffre (U+2007), les espaces restent pour que les lignes se coupent pareil, et la barre est en `aria-hidden`. La zone porte `aria-busy="true"` et un message lecteur d'écran : « Chargement de la séance proposée », « … des exercices », « … de la fiche », « … de l'historique », « … de la séance ».
- **Barres** : `--c-surface-2` sur le fond, rouge foncé sur l'aplat, fond de page dans les blocs gris. Elles respirent (opacity 1 → 0,55, 1,4 s), immobiles si mouvement réduit.
- **Ce qui ne se met pas en barre** : ce qui ne dépend pas des données (titres de section, filtres, en-têtes de tableau, navigation, bouton d'action). Les marques PR sont retirées : on ne les connaît pas encore.
- **Corps** : neutre (sans muscle) pendant le chargement. Sur la fiche, le corps 2D s'affiche tout de suite ; le 3D se pose dessus quand il est prêt, en fondu croisé de 250 ms, puis le 2D est retiré. Sans WebGL, le 2D reste.
- **Détail d'une séance** (`seance-detail.html`) : nouvel écran de lecture, en-tête court, exercices et séries, échauffements en plus petit, marque PR par exercice.

## Mouvement

- **Discret et utile** : appui (échelle 0,97), changement d'onglet (fondu), aller-retour vers un détail (24 px + fondu), feuilles qui montent et descendent, série validée (la ligne se pose de 6 px), PR battu (le bloc monte de 8 px, la marque PR grossit de 0,8 à 1). Entre 120 et 250 ms, `transform` et `opacity` seulement.
- **Jamais bloquant** : les données changent d'abord. Valider une série reste instantané, un second appui pendant l'animation compte.
- **Mouvement réduit** : plus aucun déplacement, fondus de 120 ms seulement.
- Valeurs exactes et déclencheurs : `handoff.md`, section « Mouvement ». À essayer dans `demo-mouvement.html`.

## Catalogue

- **Un outil de recherche.** Le rouge tient le titre et le champ de recherche, la trame ferme l'en-tête en 22 px.
- **Filtres** en deux rangées qui défilent à l'horizontale : groupe musculaire (rouge plein quand il est choisi), puis matériel (encre pleine, pour ne pas mettre deux rouges en concurrence).
- **Lignes** : un petit corps de face avec le muscle principal en rouge, le nom, le matériel, la dernière performance. Les exercices déjà faits passent en premier.
- **Vide** : la recherche ne trouve rien, l'écran propose de créer sa machine, avec la raison (PR séparés).

## Historique

- **La trame devient une donnée.** Un point par jour du mois : rouge les jours de séance, cerclé d'encre quand un PR est tombé, fin et gris les jours de repos, anneau pour aujourd'hui. On voit d'un coup d'œil la régularité.
- **Liste** des séances, la plus récente en haut : date en chiffres condensés, groupe travaillé, marque PR. La durée et le détail sont dans la séance ouverte, pour garder la liste courte.
- **Vide** : la grille reste (points gris), avec une phrase et le bouton Commencer une séance.

## Profil

- **Peu de rouge** : l'aplat et sa trame courte en tête, puis des listes simples.
- **Thème** : Sombre, Clair ou Téléphone (suit le réglage du téléphone), en trois boutons de 48 px. Le choix vaut pour toutes les maquettes.
- **Séances** : le délai de repos avant de reproposer un groupe (48 h, réglable, voir règles métier).
- **Compte** : export, déconnexion, suppression.
- **Suppression du compte** : une feuille en bas, qui dit ce qui sera effacé et propose d'exporter avant. Le mot de passe est redemandé. Le bouton « Supprimer mon compte » est en encre pleine, pas en rouge : le rouge reste l'action principale de l'app. « Garder mon compte » est juste dessous. Si le mot de passe est faux : bandeau ambre, champ relié au message, et le compte n'est pas supprimé.
- **Modèle 3D** : les crédits demandés par la licence CC BY-SA 4.0 et la mention MIT du corps 2D.

## Contrôles

- **Design Slop Cop** (commande du ticket Installer Design Slop Cop) : les 7 écrans à 0/14, en sombre et en clair, états compris. Deux corrections en cours de route : sur la séance, « 2 sur 5 » sorti du titre (« hero font mix ») et numéros de série retirés (« 1·2·3 steps ») ; sur l'historique en sombre, la durée retirée des lignes (« perma dark » : trop de petit texte sur fond sombre).
- **Contraste (WCAG 2.1)** : texte secondaire sur rouge passé à `#fff0ec` en sombre (4,2:1 avant, 4,7:1 maintenant). Le reste est noté dans `tokens.scss` : texte 7:1 et plus sur fond, blanc sur rouge 5,2:1 et 5,8:1, alerte 9,8:1.
- **Débordement** : aucun défilement horizontal à 390 et 360 px.

## Licences

- Corps 3D : CC BY-SA 4.0, détail dans `fiche3d/CREDITS.md`. Crédits affichés dans le profil.
- Corps 2D : tracés de [@movekit-dev/muscle-map](https://www.npmjs.com/package/@movekit-dev/muscle-map) 1.0.0, licence MIT (Copyright (c) 2026 MoveKit). Seules les couleurs changent. Paul installera le paquet dans `front/`, ce qui embarque la licence.

## v5 : retours de salle (MAEL-474)

Après une vraie séance de 2 h. Détail pour l'intégration : `handoff.md`, section v5. Captures : `captures/v5/` (390 et 360 px, sombre et clair), refaites avec `node outils/captures-v5.mjs`.

- **Avant la séance** : Proposée, Perso ou Mes séances, en onglets dans le rouge. Nombre de machines en un geste (3, 4, 5, 6+). Perso part d'une liste vide. Mes séances : favorites, et « Refaire » avec Moins, Pareil ou Plus.
- **Séance** : type de séries au début de chaque machine, charge proposée dans les champs, PR à portée. Dégressif en une seule série (`18 × 8 → 15 × 2`, 10 reps). Poids du corps sans champ à 0 kg, lest facultatif. En fin de liste : Ajouter une machine ou Terminer.
- **Doré** : PR battu et objectif atteint, chiffres dorés sur fond sombre, quelques étoiles qui scintillent 3 fois. Jamais en aplat : l'ambre reste aux alertes.
- **Bilan** : le corps montre chaque muscle d'autant plus rouge qu'il a travaillé sur plus de machines, nombre écrit sous chaque couleur. Gris = pas travaillé. Lien discret pour un complément.
- **Compte** : 4 questions facultatives après l'inscription, reprises dans le profil.
- **Pictogrammes** : 12 machines dessinées comme les étiquettes de salle, muscle visé en rouge.
