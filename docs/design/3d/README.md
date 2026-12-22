# 3D de Sport-Suivi (Diane, MAEL-469)

Essai à valider par Maël avant toute intégration. Rien ici n'est branché dans `front/`.

## Contenu

| Fichier | Rôle | Poids |
|---|---|---|
| `modeles/corps.glb` | Corps masculin, un maillage par code muscle (meshopt) | 543 Ko |
| `modeles/haltere.glb` | Haltère original, sans marque | 66 Ko |
| `modeles/presse-pectorale.glb` | Essai de machine, **non retenu** (voir plus bas) | 52 Ko |
| `demo/fiche-machine-3d.html` | Fiche machine v3 de Léa avec le corps 3D | — |
| `demo/corps-scene.js` → `corps-scene.bundle.js` | Scène du corps (three.js inclus, minifié) | 9 Ko → 663 Ko (≈ 170 Ko gzip) |
| `demo/index.html`, `scene3d.js` | Démo de l'haltère (connexion, PR battu) | — |
| `demo/lea/` | Copie de `v3.css`, `corps.js` (secours 2D) et du dessin de la presse, branche `design/direction-visuelle` | — |
| `scripts/` | Génération des GLB et des captures | — |
| `captures/` | 390 px, sombre et clair | — |

Dans l'app, Vite ne garde de three.js que ce qui sert : le paquet de la démo est plus gros que ce qu'aura le front.

## Refaire les fichiers

```bash
cd docs/design/3d
npm install            # dépendances locales à ce dossier, rien de global
npm run build          # haltère, corps, paquet de la démo
npm run serve          # puis http://localhost:8765/demo/fiche-machine-3d.html
node scripts/captures-fiche.mjs   # avec le serveur lancé ; utilise le Chrome installé
```

Paramètres de la démo : `?theme=clair`, `?angle=0.75`, `?principal=lats&secondaires=biceps,traps`, `?sans3d` (secours 2D).

## Codes des muscles

Les maillages portent les 15 codes de `back/src/catalog/reference.ts` (branche `feat/catalogue`) : `chest shoulders biceps triceps forearms traps lats lower_back abs glutes quads hamstrings adductors abductors calves`, plus `silhouette` (tête, mains, pieds, tibias, toujours neutre). Un code peut avoir plusieurs maillages : three.js les renomme `lats_1`…, la scène enlève ce suffixe.

Ce qui a demandé du travail sur le modèle source :

- **Grand dorsal** : absent de BodyParts3D. Il est reconstruit avec la peau du dos, découpée selon un contour et glissée sous la surface. Bonne lecture de loin, ce n'est pas une anatomie exacte.
- **Biceps / triceps** : réunis dans `upper_arm_muscles`, séparés par composantes connexes (avant ou arrière de l'humérus). Le brachial part avec le biceps.
- **Fessiers / abducteurs** : `gluteal` séparé de la même façon (moyen fessier, petit fessier et tenseur du fascia lata → `abductors`).
- Rhomboïdes → `lats`, cou → `traps`, comme dans `reference.ts`.

## Choix de la bibliothèque

Gardé : **open-anatomy-3d 0.1.0** (modèles CC BY 4.0, code MIT). C'est la seule source libre trouvée qui donne des muscles en maillages séparés et nommés, déjà au format glTF. Z-Anatomy est plus complet mais sous CC BY-SA (partage à l'identique). MakeHuman (CC0) donne un beau corps, mais sans muscles séparés. Défauts connus : grand dorsal manquant, cou et tête un peu bruts à la jonction.

## Règles pour l'intégration (Paul)

- Charger `corps-scene` par `import()` quand la scène approche de l'écran (`IntersectionObserver`), jamais sur l'écran de saisie d'une série.
- Sans WebGL, en cas d'échec ou hors connexion : le corps 2D de Léa (muscle-map) reste affiché. La page ne dépend jamais de la 3D.
- Rendu à la demande : une image seulement pendant un geste, l'élan ou la bascule face/dos ; arrêt hors écran. L'ombre n'est recalculée que pendant ces images.
- Rotation au doigt horizontale uniquement, `touch-action: pan-y` : le défilement vertical de la page reste libre.
- `prefers-reduced-motion` : la 3D reste, mais sans élan ni bascule animée.
- Orientation de départ vers le muscle principal : `ANGLE_PAR_MUSCLE` dans `corps-scene.js`.
- Couleurs : variables `--c-3d-*` dans le thème ; le principal et le secondaire sont plus écartés qu'en 2D, la lumière les rapprochant.

## Presse pectorale 3D : non retenue

L'essai (`scripts/presse.mjs`, `captures/essai-presse-*.png`) fait jouet : bras et poignées qui flottent, proportions approximatives. Le dessin SVG de Léa reste la meilleure option pour la machine.

## Crédits (à afficher dans Profil › Crédits)

> Anatomie : BodyParts3D © The Database Center for Life Science (CC BY 4.0). Modifié par open-anatomy-3d (https://github.com/MervinR07/open-anatomy-3d), CC BY 4.0, puis réduit et redécoupé pour Sport-Suivi.

Texte complet : `modeles/ATTRIBUTION.md`. Le corps 2D de secours vient de @movekit-dev/muscle-map (MIT).
