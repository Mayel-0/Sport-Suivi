# Intégration des maquettes v4 (pour `front/`)

Léa, MAEL-463, 22 décembre 2026. À utiliser une fois les écrans validés par Mael.

## Ordre conseillé

1. `tokens.scss` dans `front/src/styles/`, polices Barlow et Barlow Condensed avec @fontsource.
2. Composant `Trame` : un `<canvas aria-hidden>` sur la zone rouge, logique de `commun.js` (fonction `trame`). Props : `portee`, `rMax`, `gris`, `pieds`. Redessiner au changement de thème et au redimensionnement (ResizeObserver).
3. Barre basse (`.bas`) : bouton d'action + navigation dans un seul bloc collant, pour que rien ne passe dessous.
4. Écrans dans l'ordre : séance en cours, accueil, connexion, fiche machine, catalogue, historique, profil.

## Points à ne pas perdre

- **Séance** : les champs reprennent la série précédente ; le bouton affiche ce qu'il enregistre (« Valider 60 kg × 8 »). La série est écrite sur le téléphone avant l'envoi. États : `pr`, `hors-ligne`, `envoi-arrete` (bouton Réessayer). Pas de navigation basse pendant la séance.
- **Erreurs** : bandeau `--c-alerte` (jaune ambre) + icône triangle + texte. Jamais `--c-rouge`.
- **Corps 3D** (fiche) : charger `corps.glb` à la demande (`fetch`), three.js en import dynamique. Sans WebGL ou en cas d'échec : corps 2D (`@movekit-dev/muscle-map`), une vue à la fois. Code lisible dans `fiche3d/corps3d-source.js`.
- **Corps 2D** (accueil, catalogue) : `@movekit-dev/muscle-map`, couleurs `--m-neutre`, `--m-principal`, `--m-secondaire`.
- **Nom long** sur la fiche : au-delà de 20 signes, classe `fiche--long`.
- **Thème** : `data-theme` sur `<html>`, posé avant le premier rendu (script en tête) pour éviter un flash. « Téléphone » suit `prefers-color-scheme`.
- **Crédits** : le bloc « Modèle 3D » du profil est obligatoire (CC BY-SA 4.0), avec `fiche3d/CREDITS.md` dans le dépôt.
- **Mouvement réduit** : pas d'élan sur le corps, pas d'apparition animée du bloc PR.

## Correspondance maquette → route

| Maquette | Route |
|---|---|
| `connexion.html` | `/login` |
| `accueil.html` | `/` |
| `seance.html` | `/seance/:id` |
| `catalogue.html` | `/exercices` |
| `fiche-machine.html` | `/exercices/:id` |
| `historique.html` | `/historique` |
| `profil.html` | `/profil` |

## Lancement, inscription, squelettes (v4.1)

- **Lancement** : coller `lancement-fragment.html` dans `front/index.html`, juste après `<body>` (après le script de thème, qui est déjà en tête). Précharger la police : `<link rel="preload" href="…/barlow-condensed-latin-700-normal.woff2" as="font" type="font/woff2" crossorigin>`, sinon « Sport-Suivi » change de police pendant l'affichage. Quand le premier écran est rendu (`useEffect` du composant racine, après le premier `RequireAuth` résolu) : `el.classList.add('lancement--fin')`, puis `el.remove()` à `animationend` (filet : `setTimeout` 250 ms). Rien à faire si l'app est prête en moins de 200 ms : le bloc est encore transparent, on le retire sans fondu.
- **Inscription** : route `/inscription`, publique comme `/login`. Une route privée sans session redirige toujours vers `/login`. Erreurs API à brancher : 409 email déjà pris, 429 trop de tentatives, 403 inscriptions fermées, réseau absent = hors ligne. Mot de passe : 12 caractères au moins (`PASSWORD_MIN_LENGTH`), règle affichée avant l'envoi.
- **Squelettes** : un composant par écran qui rend le vrai gabarit avec des données factices, chaque texte enveloppé dans `<span class="sq" aria-hidden="true">` dont les signes sont remplacés par U+2007. Le conteneur porte `aria-busy="true"` et un `role="status"` caché (« Chargement de … »). À l'arrivée : même composant avec les vraies données, classe `arrive` sur les textes (fondu 160 ms). Fiche : corps 2D d'abord, canvas 3D posé dessus à `opacity: 0`, puis fondu croisé 250 ms et retrait du 2D.

## Mouvement (valeurs exactes)

Tout est dans `mouvement.css`, à reprendre tel quel. Démonstration : `demo-mouvement.html`.

| Geste | Déclencheur | Propriétés | Durée | Courbe |
|---|---|---|---|---|
| Appui sur un bouton (`.btn`, `.btn-ico`, ligne de série, bascule) | `:active` | `transform: scale(.97)` | 120 ms à l'appui, 160 ms au relâché | `cubic-bezier(.2, .8, .2, 1)` |
| Changement d'onglet | clic dans la navigation basse | `opacity 0 → 1` sur le nouvel écran, l'ancien retiré tout de suite | 160 ms | `cubic-bezier(.2, .8, .2, 1)` |
| Aller vers un détail (séance, fiche, détail d'historique) | navigation `push` | `opacity 0 → 1`, `translateX(24px) → 0` | 220 ms | `cubic-bezier(.2, .8, .2, 1)` |
| Retour | chevron ou geste retour | `opacity 0 → 1`, `translateX(-24px) → 0` | 220 ms | `cubic-bezier(.2, .8, .2, 1)` |
| Feuille qui monte | ouverture | voile `opacity 0 → 1` (200 ms, linéaire) ; feuille `translateY(100%) → 0` | 240 ms | `cubic-bezier(.2, .8, .2, 1)` |
| Feuille qui descend | Fermer, toucher le voile, action faite | voile `opacity → 0` ; feuille `translateY(0) → 100%`, retrait à `animationend` | 180 ms | `cubic-bezier(.4, 0, 1, 1)` |
| Série validée | la série est ajoutée à l'état local (et écrite sur le téléphone) | nouvelle ligne `opacity 0 → 1`, `translateY(-6px) → 0` | 180 ms | `cubic-bezier(.2, .8, .2, 1)` |
| PR battu | la série validée bat le PR (calcul local) | bloc « Nouveau PR » `opacity 0 → 1`, `translateY(8px) → 0` ; marque PR `scale(.8) → 1`, 60 ms après | 250 ms | `cubic-bezier(.2, .8, .2, 1)` |
| Arrivée des données | fin d'un squelette | `opacity 0 → 1` sur les textes | 160 ms | `ease-out` |
| Corps 2D → 3D | modèle prêt | fondu croisé `opacity` | 250 ms | `ease-out` |

**Jamais bloquant.** Les données changent d'abord, l'animation suit : on n'attend jamais `animationend` pour enregistrer, naviguer ou réactiver un bouton. Valider une série reste instantané : écriture locale, ligne ajoutée, champs prêts pour la série suivante, puis l'animation se joue. Un second appui pendant l'animation valide une deuxième série.

**Mouvement réduit** (`prefers-reduced-motion: reduce`) : plus aucun `transform` (ni échelle à l'appui, ni glissement, ni montée de feuille). Les apparitions deviennent des fondus de 120 ms, linéaires. La trame du lancement et la respiration des squelettes s'arrêtent. Le corps 3D n'a plus d'élan.

**Pas de** rebond, ressort, parallaxe, effet de brillance ou de flou, ni d'animation en boucle hors chargement.

## v5 : retours de salle (MAEL-474)

Léa, 23 décembre 2026, après la séance de 2 h de Maël. À intégrer une fois validé par Maël. Fichiers communs en plus : `v5.css` (après `v3.css` et `mouvement.css`), `pictos.js`, section v5 de `tokens.scss`. Captures : `captures/v5/`, script `outils/captures-v5.mjs`.

| Maquette | Route | États (`?etat=` sauf mention) |
|---|---|---|
| `depart.html` | `/` (remplace le haut de l'accueil v4) | `?vue=proposee` (défaut), `?n=3…6`, `?vue=perso`, `?vue=mes`, `?vue=mes&etat=vide`, `etat=refaire` |
| `seance.html` | `/seance/:id` | v4 + `type`, `proche`, `degressif`, `pr` (doré), `objectif`, `pdc`, `pdc-lest`, `perso-vide`, `fin-liste`, `ajouter` (`&groupe=dos`) |
| `bilan.html` | `/seance/:id/bilan` (proposé) | défaut, `complement`, `sans-pr` |
| `bienvenue.html` | `/bienvenue`, juste après l'inscription | défaut, `rempli` (aussi ouvert depuis le profil) |
| `profil.html` | `/profil` | nouvelle section « Toi » |
| `pictos.html` | — | planche des 12 pictogrammes |

### Avant la séance (`depart.html`)
- Trois onglets dans l'aplat rouge, au pouce : Proposée, Perso, Mes séances (`role="tablist"`). Le dernier choisi est retenu.
- **Proposée** : même scène que l'accueil v4, puis « Combien de machines ? » en 4 boutons (3, 4, 5, 6+), `role="radiogroup"`. La liste suit tout de suite, sans rechargement. 6+ = 6 machines, la suite s'ajoute en séance. Défaut : réglé par l'intensité du profil (3, 4, 5), sinon 5.
- **Perso** : scène courte sans corps, rien n'est proposé. « Commencer à vide » ouvre la séance sur le choix de la première machine.
- **Mes séances** : favorites d'abord (étoile pleine, `aria-pressed`), puis les autres. « Refaire » ouvre une feuille : Moins, Pareil, Plus (défaut Plus), et chaque machine avec la dernière fois et la cible. Plus = +2,5 kg, ou +1 rep au poids du corps ; Moins l'inverse. Une séance se garde depuis le bilan (« Garder »).
- **Vide** : phrase qui dit comment en garder une.

### Séance (`seance.html`)
- **Type de séries** au début de chaque machine (avant la 1re série) : Progressif, Constant, Dégressif, avec un pictogramme. Retenu par machine pour la fois suivante ; ensuite il reste en bascule à côté de « Série n ».
- **Charge proposée** : les champs sont préremplis avec elle, une ligne dit pourquoi (« Proposé : 65 kg, 2,5 kg de plus (progressif) »). Règles proposées : progressif = dernière série + 2,5 kg ; constant = même charge que la série précédente ; dégressif = charge de départ de la dernière fois, puis −2,5 kg par baisse.
- **PR à portée** : quand une rep de plus, ou 2,5 kg de plus, battrait le PR. Bloc neutre avec étoile en contour, pas doré : rien n'est encore battu.
- **Dégressif** : « Puis, sans pause » ajoute une baisse (kg et reps, réglages plus bas). Validé en une seule série : `18 × 8 → 15 × 2`, comptée 10 reps. Le bouton dit tout ce qu'il enregistre.
- **Doré** (`pr`, `objectif`) : bloc `.record.or` à la place des repères, chiffres en `--c-or`, 4 étoiles qui scintillent 3 fois puis restent. La série porte `.marque-or` (étoile + « PR » ou « Objectif ») et ses chiffres passent en doré sur `--c-or-fond`. Annonce lecteur d'écran inchangée. Le bloc PR de référence (rouge foncé) ne change pas : le doré est réservé à ce qui vient de tomber.
- **Poids du corps** (`pdc`) : aucun champ kg. Un bloc « Poids du corps » avec « + Lest ». Le lest ouvre un réglage « lest, kg » (`pdc-lest`). Valider dit « 10 reps » ou « +10 kg × 8 ». Repères : « 10 reps / poids du corps ».
- **Fin de liste** (`fin-liste`) : sous la dernière machine, « Ajouter une machine » et « Terminer » à la place de « Ensuite ». Vaut pour tous les types de séance.
- **Ajouter une machine** : recherche, filtres par groupe (rouge plein = choisi), « Tes machines » avec la dernière fois, puis « Catalogue » avec « Première fois ». Chaque ligne a son pictogramme. En séance perso vide, ce même choix est la page.

### Bilan (`bilan.html`)
- S'ouvre après « Terminer ». Ordre : en-tête (groupe, durée, machines, marque dorée si PR), corps face et dos, échelle, détail par muscle, lien complément, bloc doré, comparaison avec la dernière séance du même type.
- **Corps** : chaque muscle prend `--b-1` à `--b-4` selon le nombre de machines qui l'ont fait travailler (principal ou secondaire, séries hors échauffement). 0 = `--m-neutre`. Le nombre est écrit sous chaque couleur et dans la liste ; le `role="img"` liste tout en clair.
- **Complément** : un lien discret, jamais une feuille qui s'ouvre seule. Il propose 2 machines pour le groupe non travaillé depuis le plus longtemps et rouvre la séance avec elles.
- **Bas** : « Garder » (range la séance dans Mes séances, `aria-pressed`) et « Fermer ».

### Création de compte et profil
- `/bienvenue` après l'inscription : objectif (4 choix), intensité (Douce, Normale, Soutenue → 3, 4, 5 machines), taille (cm), poids (kg). Tout est facultatif : toucher à nouveau un choix le retire. « Continuer » et « Passer » ont le même poids visuel.
- Profil : section « Toi » en tête, une ligne par réponse, « À remplir » si vide. Elle rouvre le même écran (titre « Toi », Enregistrer / Annuler).

### Pictogrammes (`pictos.js`, `pictos.html`)
- 12 dessins originaux en SVG, grille 48 : machine en traits fins `encre-2`, corps en traits épais `encre`, muscle visé en plein rouge. Vue de profil sauf l'écarté. Inspirés du principe des étiquettes collées sur les machines en salle, sans reprendre le dessin d'aucune marque.
- Composant proposé : `<Picto id="tirage-vertical" />`, `aria-hidden` (le nom de la machine est lu à côté). Champ `picto` à ajouter au catalogue ; sans valeur, `curl` sert de repli : à remplacer par un picto neutre si Maël préfère.

### Mouvement
- Étoiles : `scintille`, 900 ms `ease-in-out`, 3 fois, décalées de 0 à 600 ms, puis immobiles. Mouvement réduit : immobiles d'emblée.
- Tout le reste reprend `mouvement.css` (feuilles, appui, série validée, bloc doré = animation `.record`).

### Contraste
- `--c-or` sur `--c-or-fond` 10,8:1, `--c-or-2` 7,3:1, `--c-or-texte` 13,2:1. Le bloc doré a la même luminance que l'ambre des alertes : on les distingue par la forme (aplat ambre + triangle + texte foncé contre chiffres dorés sur fond sombre + étoiles) et la saturation.
- Échelle du bilan : certaines teintes sont sous 3:1 avec le fond (1 machine en sombre 1,9:1, en clair 1,6:1). Accepté parce que le nombre est écrit partout ; à revoir si Maël veut la couleur seule.

### Choix anti-générique
- Le doré ne vit que sur un fond sombre, en chiffres, jamais en dégradé ni en aplat : il ressemble à une plaque de trophée gravée, pas à un badge.
- Les pictos suivent la logique des étiquettes de salle (profil, muscle en couleur) plutôt qu'un jeu d'icônes générique.

### Points ouverts
- Route du bilan et stockage de « Garder », du type de séries par machine, des réponses de `/bienvenue` (colonnes `users` : `goal`, `intensity`, `height_cm`, `weight_kg`, toutes nullables).
- PR d'une série dégressive : proposé = charge et reps de la première partie (18 × 8), le total (10) sert à l'affichage et au volume.
