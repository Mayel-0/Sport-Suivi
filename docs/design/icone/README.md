# Icône de l'app : 3 pistes

Léa, MAEL-474, 25 décembre 2026. À choisir par Maël. Paul intègre ensuite (MAEL-480). Rien n'est dans `front/`.

Planche : `planche.png` (et `planche@2x.png`). Chaque piste à 180, 60 et 32 px, en carré arrondi façon iPhone et en rond façon Android, sur fond clair et sur fond sombre, puis sur un écran d'accueil chargé.

| Dossier | Piste | Idée |
|---|---|---|
| `a-s-trame/` | A, le S tramé (recommandée) | L'en-tête de l'app en miniature : l'aplat rouge qui se dissout en points, avec le S blanc de Sport-Suivi par-dessus. |
| `b-disque/` | B, le disque | Un disque rouge plein dont le bord se défait en points. |
| `c-marches/` | C, les marches | Trois marches qui montent, comme une série progressive. Sous la base, la trame se dissout. |

Chaque dossier contient trois fichiers :
- `icone.svg` : plein bord, sans coins arrondis (le téléphone les coupe), 512 × 512. Sert pour `apple-touch-icon` et pour `purpose: "any"`.
- `icone-maskable.svg` : le sujet tient dans le cercle central de 80 % et le fond va jusqu'au bord. Sert pour `purpose: "maskable"`. Pour B et C, seuls les plus petits points de la trame débordent du cercle : s'ils sont coupés, on ne perd que la fin du fondu.
- `favicon.svg` : version simplifiée pour 32 px, avec moins de points et des points plus gros.

## Valeurs

- Rouge `#d42219` (le rouge du thème sombre), fond `#120f0e`, S en blanc `#ffffff`. Blanc sur rouge : 5,2:1.
- Le S est le glyphe de Barlow Condensed Bold (700), converti en tracé. Aucun texte vivant dans les SVG. Licence SIL Open Font License, la même police que l'app.
- La trame reprend la fonction `trame()` de `commun.js` : rangées décalées, points qui rétrécissent en descendant, bord irrégulier donné par deux sinus. Rien n'est tiré au hasard : les fichiers se régénèrent à l'identique.

## Régénérer

```
python generer.py <chemin vers barlow-condensed-latin-700-normal.woff2>   # fontTools et brotli requis
python3 -m http.server 8791 --bind 127.0.0.1   # depuis docs/design
node icone/capture.mjs                          # refait planche.png et planche@2x.png
```

## Contrôles

- Design Slop Cop sur `planche.html` : 0/14, score 0/100. L'outil analyse des pages web, pas des icônes : ce résultat vaut pour la planche. Pour les icônes elles-mêmes, j'ai vérifié à la main qu'il n'y a ni dégradé, ni lueur, ni haltère, ni marque connue.
- À 60 px sur un écran d'accueil chargé, A se repère tout de suite : c'est le seul carré rouge vif avec une lettre blanche. B et C, sur fond noir, se perdent davantage parmi les icônes sombres.
- À 32 px, les trois favicons gardent leur forme. Celui de A garde une rangée de points.

## Pour Paul, une fois la piste choisie

- Exporter en PNG 180 (`apple-touch-icon`), 192 et 512 (`any` et `maskable`), et 32 (favicon, ou le SVG directement).
- Manifeste : `background_color` et `theme_color` en `#120f0e` pour A, B et C. Pour A, `theme_color` peut aussi être le rouge `#d42219`, pour que l'écran de lancement continue l'icône.

## Variantes avec l'haltère (demande de Maël, 25 décembre)

Maël préfère B et demande une haltère blanche de biais à la place du S de A et au centre de B. Planche : `planche-haltere.png` (et `@2x`), ou `planche.html?v=2`.

| Dossier | Piste |
|---|---|
| `a2-haltere-trame/` | A2 : l'aplat qui se dissout de A, avec une haltère blanche inclinée à −32°. |
| `b2-haltere-disque/` | B2 : le disque tramé de B, avec la même haltère au centre (recommandée). |

- L'haltère est dessinée pour l'app, sans aucune icône de banque d'images : vue de côté, deux disques coupés droit de chaque côté (le grand dedans, le petit dehors), comme les pictogrammes de machine. La barre fait 11 % de la longueur, et 13 % dans les favicons, pour rester visible à 32 px.
- Elle est blanche pour ressortir : noire, elle se confondrait avec le fond `#120f0e` à côté du rouge. Blanc sur rouge : 5,2:1.
- Version maskable : l'haltère tient dans le cercle de 80 % (le coin le plus éloigné est à 185 px du centre, la limite est à 205).
- Design Slop Cop sur `planche.html?v=2` : 0/14.
