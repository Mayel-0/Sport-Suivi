# Direction visuelle Sport-Suivi

## v3.1 (en cours) : fiche machine, corps 3D au centre

Léa, MAEL-463, 22 décembre 2026. Style v3 validé par Mael ; v3.1 = fiche machine refaite autour du corps 3D que l'on tourne au doigt. Mise en page et décor : Léa. Modèle et interaction : Diane (branche `design/3d`, dossier `docs/design/3d/`). Les autres écrans suivront une fois ce décor validé.

| Fichier | Contenu |
|---|---|
| `fiche-machine.html` | Fiche machine. `?theme=clair`, `#muscle` (muscle touché), `?sans3d` (corps 2D de secours) |
| `v3.css` | Couleurs des deux thèmes, décor, corps (maquette ; `tokens.scss` mis à jour après validation) |
| `illustrations/corps.js` | Corps 2D de secours, tracés MoveKit (voir Licences) |
| `captures/v3/` | Sombre et clair, 390 et 360 px : écran d'ouverture, muscle touché, historique, secours 2D |

**Premier écran, sans défiler.** Nom de la machine, puces des muscles (principal, secondaires), le corps sur son plateau, puis dernière fois et PR côte à côte. Le bouton et la navigation restent en bas. L'historique commence sous le premier écran et se lit en entier en défilant, sans rien sous le bouton.

**Décor.** Un coin de salle : mur du fond, mur de gauche en fuite, plinthe, sol. Lumière en haut à droite, comme la lumière directionnelle de la scène 3D (position 1.5, 3, 4) ; l'ombre portée du plateau part donc vers la gauche. Le canevas 3D est transparent, le décor est en CSS derrière. Couleurs neutres chaudes, pas de dégradé violet, de halo, de grille ni de texture.

**Le corps.** Posé sur un plateau tournant (un disque au sol avec deux flèches) : on comprend qu'il tourne avant de lire « Glisse pour tourner ». Il démarre de trois quarts pour se lire comme un volume. Toucher un muscle ou une puce affiche une bulle : nom et rôle. Couleurs alignées sur celles du modèle de Diane. Si la 3D ne charge pas (pas de WebGL, mouvement réduit, hors connexion), le corps 2D face et dos prend la même place sur le plateau.

**Rouge.** Plus d'aplat rouge en haut : le rouge reste sur les muscles, le PR et le bouton d'action.

**Retiré.** Le dessin de la presse pectorale : il était raide et la poignée se lisait mal. Une machine ne reviendra qu'en 3D propre.

**Contraste (WCAG 2.1).** Textes sur le décor : 4,6:1 au minimum (« Glisse pour tourner » en clair), titres 11:1 et plus. Blanc sur bouton rouge : 5,2:1 et 5,8:1. Texte sur l'aplat PR : 6,5:1 au minimum. PR en rouge dans l'historique : 6,2:1 et 6,0:1.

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
