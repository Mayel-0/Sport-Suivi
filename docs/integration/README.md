# Intégration des maquettes v4 (MAEL-471)

Chaque planche montre la maquette v4 de Léa à gauche (`docs/design/captures/v4`, branche `design/direction-visuelle`) et l'app à droite, à la même taille : 390 × 844 et 360 × 780, en sombre et en clair. Une planche sans maquette à gauche est un état que Léa n'a dessiné qu'à une taille ou un thème.

Captures prises sur l'app réelle : back et base PostgreSQL locale, compte de test, six séances saisies par l'API, Chrome sans tête (WebGL logiciel pour le corps 3D).

## Écrans

| Écran | Planches |
|---|---|
| Séance | `seance`, `seance-corriger`, `seance-ajouter`, `seance-pr`, `seance-echauffement`, `seance-hors-ligne`, `seance-envoi-arrete` |
| Accueil | `accueil`, `accueil-reprendre` (séance en pause) |
| Connexion | `connexion`, `connexion-erreur` |
| Fiche machine | `fiche` (corps 3D), `fiche-secours-2d` (modèle injoignable : corps 2D) |
| Catalogue | `catalogue`, `catalogue-vide` |
| Historique | `historique` |
| Profil | `profil`, `profil-supprimer`, `profil-supprimer-erreur` |

## Mesures

`outils/mesures.mjs` ouvre la maquette et l'app dans le même navigateur. Pour chaque élément clé, il compare la position, la hauteur, la police et les couleurs : 86 mesures, détail dans `mesures.md`. La maquette garde 47 px de fausse barre d'état, l'app 16 px (`--haut`, ou la zone sûre du téléphone). Tout est donc décalé de 31 px vers le haut, et les hauteurs de rouge sont ajustées par `rouge()` dans `tokens.scss`.

Écarts restants (14), tous expliqués :

- **Données réelles plus longues** : la raison de la proposition ne répète plus le groupe (« Pas travaillé depuis 13 jours »). Un nom d'exercice sur deux lignes (« Tirage vertical prise large », à 360 px) fait grandir l'en-tête rouge : le contenu descend de 25 px au lieu de passer sous les pointillés.
- **Ajouts à valider par Léa** : sur la fiche, une ligne « 1RM estimé » dans le bloc PR (règle du projet, déjà affichée avant). Elle a aussi une ligne matériel sous les repères (le nom anglais est retiré). La colonne Principal / Secondaires reste sur fond uni, sans points rouges. L'historique descend de 60 px.
- **Sans effet visible** : la couleur de texte héritée par l'aplat rouge du catalogue et de l'historique. Le filtre « Pecs » est enfoncé dans la maquette, alors qu'aucun filtre n'est choisi à l'arrivée dans l'app.

## Refaire les captures

Les captures demandent un back sur une base de test, le front (`vite --port 5471`, `API_URL` vers le back) et un compte de test. L'identifiant et le mot de passe passent par `CAPTURES_EMAIL` et `CAPTURES_MDP`, jamais dans le code.

```bash
cd docs/integration/outils && npm i playwright-core   # hors du dépôt de préférence
node seed.mjs                                          # six séances de démonstration
node captures.mjs /tmp/brut
node compose.mjs /tmp/brut <docs/design/captures/v4> ..
node mesures.mjs ../mesures.md                         # maquettes servies sur :8471
node ecrans.mjs [/tmp/debordements]                    # contrôle des débordements (ci-dessous)
```

## Contrôle des débordements

`captures.mjs` s'arrête si un texte dépasse le haut de la page ou sort de l'écran, ou si un signe de ponctuation (« ? », « ! », « : »…) se retrouve seul en début de ligne (`outils/debordements.mjs`). `ecrans.mjs` fait le même contrôle sur tous les écrans, à 360, 375, 393 et 430 px de large et 550 et 660 px de haut (iPhone avec les barres du navigateur), texte normal et agrandi à 125 %, plus le zoom 125 % de Safari (314 px). Il prend les noms les plus longs du catalogue (58 caractères, « Hyperextensions ») et l'accueil d'un compte sans séance (`CAPTURES_VIDE`). Il sort en erreur s'il en trouve un et enregistre une capture de chaque cas fautif si on lui donne un dossier.

## Maquettes v4.1 (MAEL-473)

Planches ajoutées : `lancement`, `inscription` et ses états (`-vide`, `-court`, `-email-pris`, `-tentatives`, `-complet`, `-envoi`, `-hors-ligne`), `accueil-choisir`, et les squelettes `accueil-chargement`, `catalogue-chargement`, `fiche-machine-chargement`, `historique-chargement`, `seance-detail-chargement`. Scripts : `captures-v41.mjs`, `mesures-v41.mjs` (détail dans `mesures-v41.md`), `cls-v41.mjs` (détail dans `cls-v41.md`).

### Squelettes

Chaque écran rend son vrai gabarit avec des données d'exemple, textes derrière une barre (`ui/Squelette.tsx`, styles de Léa dans `styles/_squelette.scss`). Rien ne se voit si les données arrivent en moins de 150 ms ou sont en cache. À l'arrivée, les textes apparaissent en fondu (160 ms).

CLS mesuré sur le build de production, API retardée de 800 ms puis de 100 ms : entre 0 et 0,0005 sur les cinq écrans (seuil « bon » : 0,1). Ce qui reste vient du chargement de la police, avant l'arrivée des données. Pour y arriver :

- l'accueil reprend la dernière proposition reçue comme gabarit, donc le même nombre d'exercices. Sur un téléphone qui n'en a jamais reçu, la dernière séance n'apparaît qu'avec la vraie proposition ;
- les blocs dont la taille dépend des données (texte de la fiche, repères, listes) sont remplacés à l'arrivée, pas déplacés ;
- le bouton « Supprimer la séance » attend la séance, sa place dépend du nombre d'exercices ;
- la rangée des groupes du catalogue garde sa hauteur avant leur arrivée.

Écarts avec les maquettes de chargement, tous expliqués :

- la fiche (historique 60 px plus bas) et le détail d'une séance ont déjà ces écarts une fois chargés. Le détail n'a pas encore été repris sur `seance-detail.html` ;
- la police de quelques barres diffère (texte invisible, sans effet) ;
- à l'accueil, la dernière séance n'a pas de barre sur un navigateur neuf (voir plus haut).

### Mouvements

Valeurs de `mouvement.css` reprises telles quelles dans `styles/_mouvement.scss`. `outils/mouvements-v41.mjs` vérifie dans Chrome la classe posée, l'animation, la durée et la courbe calculées de chaque geste, en mouvement normal et réduit : 30 contrôles, 0 écart (`mouvements-v41.md`).

- **Jamais bloquant** : valider une série écrit d'abord sur le téléphone, puis la ligne joue son arrivée. Deux appuis sur Valider à moins de 500 ms comptent une seule série (rebond du doigt) ; au-delà, chaque appui compte. Le bouton n'est jamais grisé. Une feuille fermée est retirée tout de suite (focus rendu, page utilisable) : une copie inerte, cachée aux lecteurs d'écran, descend à sa place.
- **Écrans** : onglet en fondu, détail depuis la droite, chevron retour depuis la gauche. La navigation basse est dans chaque écran : elle reste en place, seul le contenu bouge (dans la démo de Léa, elle est à part).
- **Retour par glissement sur iPhone** : Safari joue déjà son animation. L'app n'en ajoute aucune quand le navigateur l'a fait (`hasUAVisualTransition`), ni quand il ne sait pas le dire. Un retour du navigateur sans animation, sur ordinateur par exemple, arrive depuis la gauche.
- **Mouvement réduit** : la règle globale qui coupait tout est remplacée par celle de Léa. Il reste des fondus de 120 ms, sans transform. La respiration des squelettes et la trame du lancement s'arrêtent, et le corps 3D n'a plus d'élan.
- Les séries et les PR déjà là à l'ouverture d'un écran ne rejouent pas leur animation.

## MAEL-479 : /bienvenue, « Toi », poids

`ecrans.mjs` contrôle aussi /bienvenue (vide et avec erreurs), /profil avec réponses, /profil/toi, /profil/poids et la correction d'une pesée : aucun débordement. Captures 390 px, sombre et clair : `captures-479/` (`outils/captures-479.mjs`), dont l'enregistrement qui échoue sans réseau (`bienvenue-hors-ligne`).

## Hors ligne et mises à jour (MAEL-480)

Contrôlé dans Chrome sur le build de production, servi comme par Nginx (`outils/pwa-serveur.mjs` : mêmes `Cache-Control`, `/api` relayé vers un back de test).

```bash
cd docs/integration/outils && npm i playwright-core        # hors du dépôt de préférence
# 3 builds : A = main d'avant (autoUpdate), B = cette version, B2 = B reconstruite (APP_COMMIT=b2-test)
node pwa-serveur.mjs <dist-B> 5471 http://localhost:3471 &
node pwa-parcours.mjs <dist-A> <dist-B> <dist-B2> /tmp/pwa   # 34 contrôles, captures 390 px sombre et clair
CAPTURES_EMAIL=… CAPTURES_MDP=… node pwa-zones-sures.mjs     # encoche 59 px et barre d'accueil 34 px simulées
node pwa-bandeau.mjs <dist-B> <dist-B2> /tmp/bandeau         # bandeau et « Serveur : … », 390 et 360 px, sombre et clair
```

`pwa-parcours.mjs` : ouvrir en ligne, couper le réseau, tuer et rouvrir Chrome, visiter tous les écrans (dont jamais visités), faire une séance entière, revenir en ligne et vérifier l'envoi sans doublon ; passer de B à B2 avec une séance en cours et des envois en attente ; « Mettre à jour l'app » sans réseau puis avec ; passer de A (autoUpdate) à B. Chrome de bureau n'émule pas le mode standalone : les zones sûres sont simulées, l'app installée reste à essayer sur un vrai iPhone et un vrai Android.
