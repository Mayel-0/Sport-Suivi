# Intégration des maquettes v4 (pour `front/`)

Léa, MAEL-463, 22 décembre 2026. À utiliser une fois les écrans validés par Mael.

## Ordre conseillé

1. `tokens.scss` dans `front/src/styles/`, polices Barlow et Barlow Condensed avec @fontsource.
2. Composant `Trame` : un `<canvas aria-hidden>` sur la zone rouge, logique de `commun.js` (fonction `trame`). Props : `portee`, `rMax`, `gris`, `pieds`. Redessiner au changement de thème et au redimensionnement (ResizeObserver).
3. Barre basse (`.bas`) : bouton d'action + navigation dans un seul bloc collant, pour que rien ne passe dessous.
4. Écrans dans l'ordre : séance en cours, accueil, connexion, fiche machine, catalogue, historique, profil.

## Points à ne pas perdre

- **Séance** : les champs reprennent la série précédente ; le bouton affiche ce qu'il enregistre (« Valider 60 kg × 8 »). La série est écrite sur le téléphone avant l'envoi. États : `pr`, `hors-ligne`, `envoi-arrete` (bouton Réessayer). Pas de navigation basse pendant la séance.
- **Erreurs** : bandeau `--c-alerte` (jaune ambre) + icône triangle + texte. Jamais `--c-rouge`.
- **Corps 3D** (fiche) : charger `corps.glb` à la demande (`fetch`), three.js en import dynamique. Sans WebGL ou en cas d'échec : corps 2D (`@movekit-dev/muscle-map`), une vue à la fois. Code lisible dans `fiche3d/corps3d-source.js`.
- **Corps 2D** (accueil, catalogue) : `@movekit-dev/muscle-map`, couleurs `--m-neutre`, `--m-principal`, `--m-secondaire`.
- **Nom long** sur la fiche : au-delà de 20 signes, classe `fiche--long`.
- **Thème** : `data-theme` sur `<html>`, posé avant le premier rendu (script en tête) pour éviter un flash. « Téléphone » suit `prefers-color-scheme`.
- **Crédits** : le bloc « Modèle 3D » du profil est obligatoire (CC BY-SA 4.0), avec `fiche3d/CREDITS.md` dans le dépôt.
- **Mouvement réduit** : pas d'élan sur le corps, pas d'apparition animée du bloc PR.

## Correspondance maquette → route

| Maquette | Route |
|---|---|
| `connexion.html` | `/login` |
| `accueil.html` | `/` |
| `seance.html` | `/seance/:id` |
| `catalogue.html` | `/exercices` |
| `fiche-machine.html` | `/exercices/:id` |
| `historique.html` | `/historique` |
| `profil.html` | `/profil` |
