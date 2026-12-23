# Revue des muscles (MAEL-475 B)

Les muscles du catalogue venaient de free-exercise-db, regroupés par nous, sans vérification. Cette revue les compare à une source d'anatomie et note ce qui reste incertain.

## Source

[Atlas musculaire de l'université de Washington](https://rad.uw.edu/muscle-atlas/), département de radiologie. Une fiche par muscle : origine, insertion, action. Pages consultées le 23 décembre 2026 :
[deltoïde](https://rad.uw.edu/muscle-atlas/deltoid), [grand pectoral](https://rad.uw.edu/muscle-atlas/pectoralis-major), [grand dorsal](https://rad.uw.edu/muscle-atlas/latissimus-dorsi), [grand rond](https://rad.uw.edu/muscle-atlas/teres-major), [trapèze](https://rad.uw.edu/muscle-atlas/trapezius), [rhomboïdes](https://rad.uw.edu/muscle-atlas/rhomboid-major-and-minor), [triceps](https://rad.uw.edu/muscle-atlas/triceps-brachii), [biceps](https://rad.uw.edu/muscle-atlas/biceps-brachii), [brachio-radial](https://rad.uw.edu/muscle-atlas/brachioradialis), [grand fessier](https://rad.uw.edu/muscle-atlas/gluteus-maximus), [droit fémoral](https://rad.uw.edu/muscle-atlas/rectus-femoris), [gastrocnémien](https://rad.uw.edu/muscle-atlas/gastrocnemius), [soléaire](https://rad.uw.edu/muscle-atlas/soleus).

ExRx était proposé, mais le site refuse les lectures automatiques (erreur 403). Il n'est donc pas cité : on ne cite pas ce qu'on n'a pas lu. Aucun texte ni image n'est recopié. Le code ne garde que le classement.

Méthode : un exercice est rangé selon le mouvement qu'il fait à l'articulation, comparé à l'action donnée par l'atlas.

| Mouvement | Muscle selon l'atlas | Faisceau dans l'app |
|---|---|---|
| Lever le bras devant (flexion) | Deltoïde antérieur, chef claviculaire du grand pectoral | Épaule avant, Pectoraux haut |
| Écarter le bras sur le côté (abduction) | Deltoïde moyen | Épaule milieu |
| Ramener le bras en arrière (extension), rotation externe | Deltoïde postérieur | Épaule arrière |
| Ramener le bras le long du corps (extension, adduction) | Grand dorsal, grand rond | Dos en largeur |
| Rapprocher les omoplates (rétraction) | Rhomboïdes, trapèze moyen | Dos en épaisseur |
| Bras qui descend vers l'avant (extension) | Chef sterno-costal du grand pectoral | Pectoraux milieu, Pectoraux bas |
| Hausser les épaules (élévation) | Trapèze supérieur | Trapèzes (sans faisceau) |

## Ce qui change pour tout le catalogue

| Avant | Après | Pourquoi |
|---|---|---|
| « middle back » → Grand dorsal | « middle back » → Trapèzes | Rhomboïdes et trapèze moyen rapprochent les omoplates, le grand dorsal ramène le bras. Les rhomboïdes sont sous le trapèze : la zone visible est le trapèze moyen. 72 exercices non revus sont concernés (22 en principal) |
| Cou → Trapèzes | Nouveau groupe « Cou » | Les exercices de nuque ne travaillent pas que le trapèze. Le corps 2D a une zone pour le cou. Le corps 3D n'en a pas : rien ne s'allume (voir plus bas) |
| Épaules en un seul groupe | Toujours un groupe, plus des faisceaux avant, milieu et arrière | Le corps 2D et 3D n'a qu'une zone par épaule. Les faisceaux servent au texte de la fiche et à la proposition |

Rowings et tirages revus : un rowing a maintenant deux muscles principaux, Grand dorsal et Trapèzes, avec le faisceau « Dos en épaisseur ». Un tirage vertical garde le Grand dorsal, avec le faisceau « Dos en largeur ». Le filtre « Grand dorsal » trouve donc toujours les rowings.

## Faisceaux

| Groupe | Faisceaux | État |
|---|---|---|
| Épaules | avant, milieu, arrière | Écrits tels quels dans l'atlas (deltoïde) |
| Pectoraux | haut, milieu, bas | L'atlas donne deux chefs : claviculaire (haut) et sterno-costal. Séparer milieu et bas est une déduction tirée de l'extension. À vérifier |
| Dos | largeur, épaisseur | Grand dorsal / grand rond d'un côté, rhomboïdes / trapèze moyen de l'autre (atlas) |
| Triceps | aucun | L'atlas cite le long chef, mais ne dit pas quel exercice l'étire plus. À vérifier |
| Biceps | aucun | L'atlas ne distingue pas les chefs selon l'exercice. À vérifier |
| Jambes | aucun | Gastrocnémien et soléaire ont la même action dans l'atlas. Rien ne permet de séparer les quadriceps selon l'exercice |

La proposition s'en sert pour compléter une séance avec le catalogue. Elle prend d'abord un exercice qui travaille un faisceau pas encore couvert. Exemple : après un développé épaules (épaule avant), elle propose un exercice pour l'épaule milieu puis l'oiseau (épaule arrière), plutôt qu'une deuxième presse.

## Exercices revus un par un

Les 103 exercices traduits et les 34 autres machines, soit 137 exercices : 43 corrigés, 69 vérifiés sans changement de groupe (faisceaux ajoutés), 25 à vérifier. Détail dans [muscles-tableau.md](muscles-tableau.md), généré par `npx tsx back/src/cli/muscles-doc.ts <exercises.json>`. Données : `back/src/catalog/muscles-revus.ts`.

Principales corrections :
- Rowing, tirages : Dos en épaisseur / en largeur (voir plus haut).
- Hip thrust, pont fessier : mollets retirés. Ce sont des fléchisseurs de la cheville, et la cheville ne bouge pas.
- Développé épaules : trapèzes ajoutés en secondaire. Le trapèze haut et bas fait tourner l'omoplate quand le bras monte.
- Élévation frontale : pectoraux haut en secondaire (chef claviculaire, flexion).
- Curl marteau : avant-bras ajoutés en secondaire. Le brachio-radial fléchit le coude ; l'atlas ne dit pas s'il travaille plus en prise neutre.
- Oiseau, face pull : épaule arrière et trapèzes (rétraction).
- Roue abdominale : grand dorsal ajouté (le bras revient le long du corps).

Ce qui reste à vérifier, avec la raison, est dans la dernière colonne du tableau. Relevés de jambes, gainage, mountain climbers, obliques, lombaires et soulevés complets ne sont pas couverts par les fiches consultées : leur classement d'origine est gardé.

## Le reste du catalogue (604 exercices)

Non revu un par un. Seules les deux règles générales s'y appliquent (middle back, cou). Ils sont après les exercices traduits dans les résultats. Suite proposée : les relire par groupe, en commençant par ceux que Maël utilise.

## Corps 2D et 3D

- 2D (MoveKit) : une zone par groupe, cou compris. Les faisceaux ne sont pas dessinés.
- 3D (modèle de Diane) : 15 zones nommées comme nos groupes, sans cou ni faisceau. Pour montrer l'épaule avant, milieu et arrière, il faudrait découper le modèle. C'est un travail sur le modèle, pas sur l'app.

## Mise en service

1. `npm run db:migrate` : migrations 0006 (poids du corps) et 0007 (table des faisceaux).
2. `npm run catalog:import` : réimporte le catalogue avec les muscles revus et le groupe Cou. Les séances et les machines perso ne sont pas touchées.
