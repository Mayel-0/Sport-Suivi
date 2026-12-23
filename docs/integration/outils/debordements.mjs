// Contrôle automatique (MAEL-473) : aucun texte au-dessus du haut de la page, ni hors de l'écran à
// gauche ou à droite, et pas de défilement horizontal. Utilisé par captures.mjs et ecrans.mjs.

/** Renvoie la liste des débordements de la page affichée (vide si tout va bien). */
export function debordements(page) {
  return page.evaluate(() => {
    const largeur = document.documentElement.clientWidth;
    const TOLERANCE = 0.5; // arrondis de sous-pixel
    const MIN = 2; // rectangles d'un pixel : textes masqués pour l'accessibilité
    const ignore = (el) =>
      el.closest('[aria-hidden="true"], [hidden], .visuellement-cache') ||
      getComputedStyle(el).visibility === 'hidden';
    // Un texte dans une zone qui défile de côté (filtres) a le droit de sortir de l'écran.
    const defileDeCote = (el) => {
      for (let p = el; p && p !== document.body; p = p.parentElement) {
        if (/(auto|scroll)/.test(getComputedStyle(p).overflowX)) return true;
      }
      return false;
    };

    const fautes = [];
    const parcours = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let noeud = parcours.nextNode(); noeud; noeud = parcours.nextNode()) {
      const texte = noeud.textContent.trim();
      const el = noeud.parentElement;
      if (!texte || !el || ignore(el)) continue;
      const plage = document.createRange();
      plage.selectNodeContents(noeud);
      for (const r of plage.getClientRects()) {
        if (r.width < MIN || r.height < MIN) continue;
        const haut = r.top + window.scrollY;
        const dehors = haut < -TOLERANCE ? `haut ${Math.round(haut)}` : r.left < -TOLERANCE ? `gauche ${Math.round(r.left)}` : r.right > largeur + TOLERANCE ? `droite ${Math.round(r.right)} > ${largeur}` : null;
        if (dehors && (haut < -TOLERANCE || !defileDeCote(el))) {
          fautes.push(`« ${texte.slice(0, 40)} » (${el.tagName.toLowerCase()}${el.className ? '.' + String(el.className).split(' ')[0] : ''}) : ${dehors}`);
          break;
        }
      }
    }
    if (document.documentElement.scrollWidth > largeur + TOLERANCE) fautes.push(`défilement horizontal : ${document.documentElement.scrollWidth} > ${largeur}`);
    return fautes;
  });
}

/** Lève une erreur listant les débordements, avec le nom de l'écran et de la variante. */
export async function verifierTextes(page, nom) {
  const fautes = await debordements(page);
  if (fautes.length) throw new Error(`${nom} : texte hors de l'écran\n  ${fautes.join('\n  ')}`);
}
