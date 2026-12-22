# Crédits du corps 3D (`corps.glb`)

## Ligne de crédit à afficher (Profil › Crédits)

> Corps 3D : hoik-muscle-model (https://github.com/kalibismail/hoik-muscle-model), d'après Z-Anatomy (Gauthier Kervyn) et BodyParts3D (© The Database Center for Life Science). Licence CC BY-SA 4.0 (https://creativecommons.org/licenses/by-sa/4.0/deed.fr). Modifié pour Sport-Suivi : zones regroupées par muscle, retouches, compression.

## Source

- Dépôt : https://github.com/kalibismail/hoik-muscle-model
- Commit : `bd78e29f969e89dd6eec060ab3910416be452eeb`, fichier `muscles.glb`
- SHA-256 du fichier source : `d7ed0fea723cb4d7eef28ab9c1a0f9559ccb81197712f59a4a7c4e57fc070017`
- Licence : Creative Commons Attribution-ShareAlike 4.0 International (CC BY-SA 4.0)
- Œuvres d'origine : Z-Anatomy (Gauthier Kervyn) ; BodyParts3D, © The Database Center for Life Science (DBCLS)

## Modifications apportées

1. `scripts/generer-corps.mjs` : les 44 zones du modèle sont regroupées sous les 15 codes muscles de l'app (`back/src/catalog/reference.ts`), plus `neutre` et `peau`, avec une seule matière ; compression meshopt. Résultat : `source/corps-hoik.glb`.
2. `scripts/reparer-corps.mjs` : nappe neutre ajoutée sous la surface du tronc pour boucher les fentes, couture du crâne adoucie (normales et couleurs de sommets). Les muscles ne sont pas déplacés. Résultat : `modeles/corps.glb`.

## Partage à l'identique

`corps.glb` et `source/corps-hoik.glb` sont des adaptations : ils restent sous CC BY-SA 4.0, quelle que soit la licence du reste du dépôt. Toute personne qui les réutilise doit garder ces crédits, citer la licence et partager ses propres modifications sous la même licence. Le code de l'app qui les affiche n'est pas concerné.
