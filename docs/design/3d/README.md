# 3D de Sport-Suivi (Diane, MAEL-469)

Corps 3D de la fiche machine validé par Maël le 22 décembre 2026. La page elle-même est faite par Léa ; ce dossier fournit le modèle et le module prêt pour l'app.

## Contenu

| Fichier | Rôle |
|---|---|
| `modeles/corps.glb` | Corps : un nom de maillage par code muscle, plus `neutre` et `peau` (CC BY-SA 4.0, voir `modeles/ATTRIBUTION.md`) |
| `source/corps-hoik.glb` | Le même avant retouche, tel que produit par `generer-corps.mjs` |
| `module/corps3d.js` | Module pour l'app : scène, rotation au doigt, toucher d'un muscle, nettoyage |
| `demo/essai-corps.html` | Banc d'essai du module (pas la page de l'app) |
| `modeles/haltere.glb`, `demo/index.html` | Haltère animé (connexion, PR battu), en attente |
| `scripts/` | Génération, retouche, captures |
| `captures/` | Planche des 15 muscles à 390 px, clair et sombre |

## Refaire les fichiers

```bash
cd docs/design/3d
npm install                          # dépendances locales à ce dossier
node scripts/reparer-corps.mjs       # source/corps-hoik.glb → modeles/corps.glb
npx esbuild module/corps3d.js --bundle --format=esm --minify --outfile=demo/corps3d.bundle.js
python3 -m http.server 8765          # puis http://localhost:8765/demo/essai-corps.html?code=lats&theme=sombre
node scripts/planche.mjs             # avec le serveur lancé ; utilise le Chrome installé
node scripts/vues.mjs                # face, dos, trois quarts : captures/verif-trous-*.png
```

`generer-corps.mjs` part de `muscles.glb` du dépôt hoik-muscle-model (commit et empreinte dans `ATTRIBUTION.md`).

## Utilisation dans l'app (Paul)

```js
// Seulement quand la fiche est affichée, jamais sur l'écran de saisie d'une série.
const { monterCorps, webglDisponible } = await import('./corps3d.js');
if (!webglDisponible()) return; // le corps 2D de Léa reste affiché
const corps = await monterCorps(boite, urlDuGlb, {
  calme: matchMedia('(prefers-reduced-motion: reduce)').matches,
  auToucher: (code) => { /* code muscle touché, ou null */ },
  signal, // AbortController : annule le chargement si on quitte la page
});
corps.peindre({ neutre, principal, secondaire }, ['chest'], ['shoulders', 'triceps']);
corps.orienterVers('chest', false);
// En quittant la fiche :
corps.detruire();
```

- Le `.glb` est chargé par `fetch` à la demande, pas en base64.
- Rien ne tourne à l'arrêt : une image seulement pendant un geste, l'élan ou une rotation demandée ; arrêt hors écran.
- `detruire()` coupe les observateurs et les écouteurs, libère géométries, matières, environnement et contexte WebGL, puis retire le canevas.
- La boîte doit avoir une taille fixée par la page ; le canevas prend 100 % et son fond est transparent.
- Glisser horizontal = tourner (le défilement vertical reste à la page) ; toucher court = `auToucher(code)`.
- Lumière et couleurs : celles de la maquette validée (`corps3d-source.js`), inchangées.
- Lombaires : dans le modèle, elles sont sous l'aponévrose du grand dorsal. Quand `lower_back` est principal ou secondaire, le grand dorsal et la nappe deviennent translucides (`VOILES` dans le module).
- Orientation de départ par muscle : `ANGLE_PAR_MUSCLE`, vérifiée sur `captures/planche-*.png`.

## Retouche du modèle (`scripts/reparer-corps.mjs`)

- Nappe neutre (`nappe`) placée 6 mm sous la surface du tronc, de la fourche aux aisselles (et sous la hanche sur les flancs) : le fond ne se voit plus à travers la taille, les aisselles, le bas-ventre, le sternum, la colonne ni entre les fessiers. Calcul : rayon de la surface externe par hauteur et par angle, puis fermeture morphologique (les creux étroits sont comblés, le reste colle à la surface). Devant, elle s'arrête sous le haut des pectoraux, sauf dans le sillon du sternum, pour ne pas les traverser.
- Couture du crâne : normales et occlusion (couleurs de sommets) mélangées de part et d'autre.
- Aucun muscle n'est déplacé ni déformé.
