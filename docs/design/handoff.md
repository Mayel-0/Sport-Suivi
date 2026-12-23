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
