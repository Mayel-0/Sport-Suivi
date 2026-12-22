# Corps 3D : sources et licence

`corps.glb` est une version modifiée de **hoik-muscle-model**
(https://github.com/kalibismail/hoik-muscle-model, commit `bd78e29f969e89dd6eec060ab3910416be452eeb`,
fichier `muscles.glb`, SHA-256 `d7ed0fea723cb4d7eef28ab9c1a0f9559ccb81197712f59a4a7c4e57fc070017`),
lui-même adapté de :

- Z-Anatomy, de Gauthier Kervyn ;
- BodyParts3D, de The Database Center for Life Science (DBCLS).

Licence : CC BY-SA 4.0, https://creativecommons.org/licenses/by-sa/4.0/

Modifications faites pour Sport-Suivi (`generer-corps.mjs`) : les 44 régions du modèle sont regroupées
sous les codes muscles de l'app (chest, shoulders, triceps…), recolorées par le thème, puis compressées
(meshopt). Notre `corps.glb` est partagé sous la même licence CC BY-SA 4.0.

Dans l'app, ces crédits s'affichent dans Profil, rubrique « Modèle 3D » (voir `profil.html`).

| Fichier | Rôle |
|---|---|
| `corps3d-source.js` | Scène three.js lisible : rotation au doigt, toucher d'un muscle, rendu à la demande |
| `corps3d.js` | La même, assemblée avec esbuild (pour les maquettes) |
| `corps.glb` | Le modèle, chargé avec `fetch` au moment d'ouvrir la fiche (686 Ko) |
| `generer-corps.mjs` | Regroupe les régions et compresse |
