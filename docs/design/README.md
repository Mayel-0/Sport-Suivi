# Direction visuelle Sport-Suivi

Léa, MAEL-463, 22 décembre 2026. À valider par Mael avant tout autre écran.

## Fichiers

| Fichier | Contenu |
|---|---|
| `tokens.scss` | Palette des deux thèmes, typographie, espacements, tailles tactiles, rayons, mouvement |
| `maquettes.css` | Les mêmes tokens en variables CSS + styles des maquettes (pas du code de prod) |
| `seance.html` | Séance en cours. `?theme=clair` pour la piste claire, `#vide` `#chargement` `#erreur` `#hors-ligne` `#pr` pour les états |
| `accueil.html` | Accueil avec la séance proposée |
| `connexion.html` | Connexion, `#erreur` pour le refus |
| `composants.html` | Planche des composants de base dans les deux thèmes |
| `handoff.md` | Passation à Paul : composants, états, comportements |
| `captures/` | Captures à 390 et 360 px (rendu x2) |

Les maquettes s'ouvrent directement dans un navigateur. En mode téléphone des outils de développement (390 × 844), on voit ce que donnera l'app.

## Les deux pistes

**Salle (sombre)** : fond presque noir neutre `#111214`, surfaces grises, rouge `#d42219` pour l'action. Les chiffres blancs ressortent le plus.

**Plein jour (clair)** : fond gris béton `#e9ebee`, cartes blanches, rouge `#c4161c`. Plus lisible au soleil ou dans une salle très éclairée.

Les deux partagent les mêmes noms de tokens : changer de thème revient à changer `data-theme` sur `<html>`.

### Recommandation : Salle (sombre)

- En salle, la lumière est souvent tamisée et l'écran est regardé entre deux séries. Un fond clair éblouit et pousse à baisser la luminosité, ce qui rend les chiffres moins lisibles.
- Le rouge ressort mieux sur fond sombre. Le bouton « Valider » se repère sans lire.
- Moins de batterie sur un écran OLED pendant une séance d'une heure, écran allumé.

On garde le thème clair dans les tokens : un réglage « Thème : sombre / clair / système » dans le profil coûte peu plus tard. Par défaut : sombre.

## Choix et raisons

**Rouge « disque »** : le rouge des disques de 25 kg en compétition. Il sert à la marque, à l'action principale et au PR battu. Il ne signale jamais une erreur.

**Erreurs en ambre**, avec un triangle et un texte qui dit ce qui s'est passé et où est la donnée. **Hors connexion en bleu acier**, avec un nuage barré : ce n'est pas une erreur, les séries sont gardées sur le téléphone. Aucun état ne repose sur la couleur seule.

**Barlow Condensed pour les chiffres et les titres, Barlow pour le texte.** Une famille étroite, proche des marquages de machines et des panneaux routiers. « 67,5 » en 56 px tient dans le champ à 360 px sans réduire la taille. Chiffres tabulaires : les colonnes de séries restent alignées.

**Angles presque droits (8 px), pas d'ombre en sombre.** Le matériel de salle est anguleux ; la hiérarchie vient de la luminosité des surfaces.

**Pas de déco.** Seul motif : la barre rouge épaisse sur la connexion, comme une bande de disque.

## Contraste (WCAG 2.1)

Calculé sur les valeurs des tokens.

| Paire | Sombre | Clair |
|---|---|---|
| Texte principal / fond | 17,0:1 | 15,2:1 |
| Texte secondaire / surface | 7,6:1 | 6,2:1 |
| Blanc sur bouton rouge | 5,2:1 | 6,0:1 |
| Rouge en texte (PR) / fond | 6,1:1 | 5,8:1 |
| Texte erreur / fond erreur | 8,0:1 | 6,6:1 |
| Texte hors ligne / fond | 8,6:1 | 7,0:1 |
| Contour de champ / surface | 3,4:1 | 3,1:1 |

Tout passe AA, la plupart des textes passent AAA.

## Points à trancher par Mael

1. Piste sombre par défaut, clair en réglage plus tard : d'accord ?
2. « Exercice suivant » : je l'ai retiré de la zone du bas pour garder la saisie entière visible à 360 px. On change d'exercice avec les onglets en haut, et le bouton « Valider » devient « Exercice suivant » une fois le nombre de séries prévu atteint. Si tu veux un bouton permanent, il faut réduire les champs de 60 à 52 px.
3. Pas du bouton + / − sur le poids : 2,5 kg proposé. Certaines machines vont de 5 en 5, d'autres de 1 en 1 : réglable par machine plus tard ?
4. Connexion : pas de « mot de passe oublié » au MVP puisque Mael crée les comptes. À ajouter si les inscriptions s'ouvrent.
