# Passation design : séance, accueil, connexion

Léa, MAEL-463. À utiliser seulement après validation de Mael. Tokens : `tokens.scss`. Les noms de classes sont des propositions BEM, Paul les adapte à ses composants React.

## Règles communes

- Colonne unique, `max-width: 480px` centrée. Le bureau affiche la même colonne, sans maquette dédiée.
- `<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">`. En haut : `env(safe-area-inset-top)` ; en bas : `max(env(safe-area-inset-bottom), 22px)`. La barre d'état et l'indicateur d'accueil des maquettes sont dessinés pour les captures, l'OS les fournit en vrai.
- Toute zone tactile ≥ 48 px. Boutons − / + : 56 × 60 px. Action principale : 64 px de haut.
- Champs à 16 px minimum (sinon iOS zoome). Poids : `inputmode="decimal"`, virgule acceptée. Reps : `inputmode="numeric" pattern="[0-9]*"`.
- Polices auto-hébergées : `@fontsource/barlow` (400, 500, 600) et `@fontsource/barlow-condensed` (500, 600, 700), sous-ensemble latin. Pas de Google Fonts en prod.
- Icônes : SVG trait 2 px, 24 px (Lucide fait l'affaire : `x`, `check`, `plus`, `minus`, `triangle-alert`, `cloud-off`, `star`, `clock`, `house`, `dumbbell`, `list`, `user`, `eye`).
- `prefers-reduced-motion: reduce` : pas de translation ni d'échelle, fondu de 120 ms au plus. Le PR reste annoncé par le texte.

## Séance en cours (`/seance/:id`) — `seance.html`

Pas de navigation basse pendant la séance : la zone du bas est réservée à la saisie.

| Bloc | Classe | Comportement |
|---|---|---|
| En-tête | `.haut` | Collé en haut. × quitte la séance sans la perdre. À droite, l'état d'envoi : « Enregistré », « N en attente » (bleu), « N non envoyée » (ambre) |
| Onglets d'exercices | `.exos` | Défilement horizontal, `aria-current="step"` sur l'exercice courant, coche sur les exercices finis, + en dernier pour ajouter |
| Repères | `.reperes` | Dernière fois (toutes les séries de la dernière séance) et PR (charge × reps + 1RM estimé, masqué au-delà de 12 reps) |
| Séries faites | `.serie` | 48 px. À droite : comparaison avec la même série de la dernière fois, ou l'état d'envoi. Un appui ouvre la correction de la série |
| Saisie | `.saisie` dans `.actions` | Collée en bas, toujours visible. Titre « Série N », rappel de la même série la dernière fois et écart (« +1 rep »). Bascule Échauffement (`role="switch"`) |
| Valider | `.btn--action` | Libellé avec les valeurs : « Valider 60 kg × 8 ». Un appui valide. Ensuite les champs gardent les mêmes valeurs : **une série identique = un seul geste** |

Préremplissage : série 1 = première série de la dernière fois sur cette machine ; séries suivantes = la série qu'on vient de valider.

### États

| État | Ancre | Rendu |
|---|---|---|
| Vide | `#vide` | Titre « Aucun exercice pour l'instant », liste « Tu fais souvent » (machines habituelles du groupe, + pour ajouter), action « Ajouter ces 4 exercices », secondaire « Chercher dans le catalogue » |
| Chargement | `#chargement` | Squelettes à la place des repères. Les champs restent utilisables avec la séance locale ; Valider désactivé tant que les repères manquent (au-delà de 3 s, réactiver Valider et laisser les repères en squelette) |
| Erreur | `#erreur` | Bandeau ambre sous l'en-tête, `role="alert"`, bouton Réessayer. Série marquée « Non envoyée ». La saisie continue |
| Hors connexion | `#hors-ligne` | Bandeau bleu acier `role="status"`, séries « En attente ». Envoi automatique au retour du réseau, le bandeau disparaît alors |
| PR battu | `#pr` | Bandeau rouge « Nouveau PR » avec la nouvelle et l'ancienne valeur, repère PR en rouge plein, série marquée PR (bord gauche rouge + étoile). Annoncé en `role="status"`. Animation : échelle 1,06 → 1 et fondu, 600 ms, `cubic-bezier(.2,.8,.2,1)`. Le bandeau reste jusqu'à la série suivante |

## Accueil (`/`) — `accueil.html`

- Date, petit titre « Prochaine séance », puis le groupe proposé en très grand.
- Raison de la proposition en une phrase (règle 5 du contexte).
- Liste de 4 à 6 exercices avec la dernière performance de chacun, « Jamais fait » sinon.
- « Autre groupe » et « Modifier la liste » : un appui chacun.
- Bloc « Dernière séance » cliquable vers l'historique, avec le PR du jour en rouge.
- « Commencer » collé au-dessus de la navigation basse (Accueil, Exercices, Historique, Profil ; Alimentation s'ajoutera au lot 2).
- Premier lancement sans historique : remplacer le groupe proposé par la liste des groupes à choisir (à dessiner après validation).

## Connexion (`/login`) — `connexion.html`

- Marque en haut, formulaire collé en bas pour le pouce.
- `autocomplete="username"` et `current-password`, bouton œil pour afficher le mot de passe (`aria-pressed`).
- Erreur : bandeau ambre au-dessus des champs, sans dire lequel des deux est faux, avec le nombre d'essais restants avant la pause.
- « Pas encore de compte ? Demande un accès à Mael. » tant que les inscriptions sont fermées.

## Choix anti-générique

Police étroite type signalétique au lieu d'Inter ; rouge disque de 25 kg et non un dégradé ; écran séance construit autour de la saisie au pouce et non d'une grille de cartes ; erreurs en ambre pour ne jamais confondre avec la marque.
