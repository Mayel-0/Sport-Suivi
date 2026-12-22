# Direction visuelle Sport-Suivi

## v3 (en cours) : étiquette de machine, rouge dominant

Léa, MAEL-463, 22 décembre 2026. Nouvelle direction demandée par Mael : le rouge porte l'écran, deux thèmes de même force (sombre, clair, choisis dans le profil), illustrations comme sur les étiquettes collées aux machines. Premier écran livré : la fiche machine, qui fixe le style. Les autres écrans attendent la validation de Mael.

| Fichier | Contenu |
|---|---|
| `fiche-machine.html` | Fiche machine, thème sombre par défaut, `?theme=clair` pour le clair |
| `v3.css` | Couleurs des deux thèmes et styles de la v3 (maquette ; `tokens.scss` sera mis à jour après validation) |
| `illustrations/presse-pectorale.svg` | Premier dessin du jeu de machines |
| `illustrations/corps.js` | Corps face et dos, tracés MoveKit (voir Licences) |
| `captures/v3/` | Fiche en sombre et en clair, 390 et 360 px, et bas de page à 390 px |

**Étiquette.** Aplat rouge pleine largeur avec le nom de la machine et son dessin, comme le panneau collé sur la machine. Dessous, le corps de face et de dos, puis la dernière fois et le PR côte à côte (le PR sur un aplat rouge foncé), puis l'historique en colonnes, sans cadres.

**Jeu de dessins de machines.** Vue de profil, utilisateur tourné vers la droite. Machine en traits blancs de 5 px (dans une boîte de 240 × 170), coussins en aplat blanc, personne en aplat presque noir avec des membres de 13 px. Les dessins vivent toujours sur l'aplat rouge, donc un seul fichier sert aux deux thèmes. Dessins originaux.

**Corps.** Silhouette sombre découpée en muscles par des filets couleur du fond. Muscle principal en rouge vif `#ff3b2f`, secondaires en rouge plus sombre `#b52a21`. La légende à droite nomme toujours les muscles : la couleur n'est jamais la seule information.

**Contraste (WCAG 2.1).** Blanc sur aplat rouge : 5,2:1 (sombre) et 5,8:1 (clair). Texte sur l'aplat PR : 8,0:1 et 6,5:1 au minimum. Texte secondaire : 8,9:1 (sombre) et 6,4:1 (clair) au minimum. Valeur PR en rouge dans l'historique : 5,4:1 et 5,2:1.

## Licences

Les tracés du corps viennent de [@movekit-dev/muscle-map](https://www.npmjs.com/package/@movekit-dev/muscle-map) 1.0.0, fichier `dist/esm/paths.js`, sous licence MIT (Copyright (c) 2026 MoveKit). Seules les couleurs changent. La licence MIT demande de garder ce copyright et le texte de la licence avec le code : Paul installera le paquet dans `front/` à l'intégration, ce qui les embarque.

---

## v2 : pistes « Caoutchouc » et « Carnet »

Léa, MAEL-463. Version 2 du 22 décembre 2026, après la passe anti-look IA. À valider par Mael avant tout autre écran.

## Fichiers

| Fichier | Contenu |
|---|---|
| `tokens.scss` | Les deux palettes, typographie, espacements, tailles tactiles, rayons, mouvement |
| `maquettes.css` | Les mêmes tokens en variables CSS et les styles des maquettes (pas du code de prod) |
| `seance.html` | Piste A, séance en cours. États : `#vide` `#chargement` `#erreur` `#hors-ligne` `#pr` |
| `accueil.html` | Piste A, accueil |
| `connexion.html` | Piste A, connexion, `#erreur` pour le refus |
| `seance-carnet.html` | Piste B, séance en cours, `#pr` |
| `handoff.md` | Passation pour l'intégration |
| `captures/` | `a-…` piste A, `b-…` piste B, en 390 et 360 px. `avant-apres/` : v1 à gauche, v2 à droite |

La planche de composants de la v1 est retirée : elle sera refaite sur la piste que Mael choisira.

## Deux pistes

| | A « Caoutchouc » (recommandée) | B « Carnet » |
|---|---|---|
| Lumière | Sombre | Claire |
| Écran séance | Un exercice à la fois, onglets en haut | Toute la séance sur une page, comme un carnet papier |
| Pour qui | Salle tamisée, regard rapide entre deux séries | Salle très éclairée ou extérieur, besoin de voir la séance entière |
| Saisie | Collée en bas, identique | Collée en bas, identique |

**Pourquoi A.** Le sol en caoutchouc et la lumière tamisée de la plupart des salles : un écran clair y éblouit et pousse à baisser la luminosité, ce qui rend les chiffres moins lisibles. Un seul exercice à l'écran laisse de la place pour la colonne « dernière fois » et le PR sans faire défiler. B reste une vraie option si Mael veut voir toute sa séance d'un coup ; elle demande plus de défilement à 360 px.

## Couleurs, d'où elles viennent

| Rôle | A | B | Raison |
|---|---|---|---|
| Fond | `#161412` | `#f2f1ee` | A : caoutchouc du sol, noir chaud. B : magnésie |
| Surface | `#23211e` | `#ffffff` | Fonte des disques |
| Traits, contours | `#8a8f96` | `#8a8f96` | Acier des barres |
| Texte | `#f1eee8` | `#1d1b19` | Magnésie sur fonte, fonte sur magnésie |
| Action, PR | `#d42219` | `#c4161c` | Disque de 25 kg (demande de Mael) |
| Erreur | `#f5c542` | `#735800` | Disque de 15 kg, jaune |
| Hors connexion | `#8cb8f0` | `#1f4f8f` | Disque de 20 kg, bleu |

Erreur et hors connexion ont toujours une icône et un texte, jamais la couleur seule.

## Contraste (WCAG 2.1, calculé sur les tokens)

| Paire | A | B |
|---|---|---|
| Texte / fond | 15,9:1 | 15,2:1 |
| Texte secondaire / fond | 10,4:1 | 6,9:1 |
| Texte secondaire / surface | 9,1:1 | 7,7:1 |
| Blanc / bouton rouge | 5,2:1 | 6,0:1 |
| Rouge en texte / fond | 6,6:1 | 6,3:1 |
| Texte / fond PR battu | 13,8:1 | 14,1:1 |
| Erreur / fond erreur | 9,5:1 | 5,9:1 |
| Hors connexion / son fond | 7,9:1 | 6,9:1 |
| Contour de champ / surface | 4,9:1 | 3,3:1 |

## Ce qui a changé depuis la v1

- Plus de barre de couleur sur un seul côté : bandeaux d'erreur et de hors connexion en fond teinté avec contour complet, PR battu en ligne teintée avec contour complet, série PR marquée par l'étoile seule.
- Texte secondaire plus clair et teinté (magnésie), 10,4:1 sur le fond au lieu de 8,4:1, et plus de gris neutre sur fond sombre.
- Titres dans l'ordre : plus de h3 après le h1 sur la séance vide, et le nom de la séance dans l'en-tête n'est plus un titre.
- Textes retirés : accroche de la connexion, « kg × répétitions », « Pecs, triceps · Machine guidée », « Commencée à 18:08 · 34 min », bandeau PR en double, phrase de la séance vide, date et sous-titre de l'accueil, nombre d'exercices et de séries de la dernière séance.
- Plus de « · » : la dernière fois devient une colonne du tableau des séries, le PR une ligne valeur / date.
- Barre rouge de la connexion retirée : elle ne portait rien.
- Titres en 600 au lieu de 700, numéros de la liste d'accueil retirés.
- Un détail propre à l'app : la série en cours est comptée en disques sur le manchon d'une barre, à côté de « Série 3 » (disques posés en magnésie, disque en cours en rouge).

## Questions toujours ouvertes pour Mael

1. Piste A ou B ?
2. « Exercice suivant » : pas de bouton permanent, on passe par les onglets (A) ou en touchant l'exercice (B). Valider devient « Exercice suivant » une fois les séries prévues faites. D'accord ?
3. Pas des boutons + / − du poids : 2,5 kg. Réglable par machine plus tard ?
4. Pas de « mot de passe oublié » au MVP, puisque Mael crée les comptes.
