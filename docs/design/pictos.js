/* Pictogrammes de machine Sport-Suivi (Léa, MAEL-474). Dessins originaux, grille 48 × 48.
 * Principe repris des étiquettes collées sur les machines en salle, sans en copier aucune :
 * la machine en traits fins gris (.pm), le corps en traits épais (.pf), le muscle visé en rouge (.pv).
 * Vue de profil, tournée vers la droite, sauf l'écarté (de face : c'est le geste qui le distingue).
 * En prod : un composant <Picto id="…" />, un SVG par machine du catalogue (champ `picto` à ajouter).
 */
(function () {
  const m = (d) => `<path class="pm" d="${d}"/>`;
  const f = (d) => `<path class="pf" d="${d}"/>`;
  const tete = (x, y) => `<circle class="pf-tete" cx="${x}" cy="${y}" r="3.8"/>`;
  const vise = (x, y, rx, ry, a = 0) => `<ellipse class="pv" cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" transform="rotate(${a} ${x} ${y})"/>`;
  const pile = (x) => `<rect class="pm" x="${x}" y="5" width="6" height="34" rx="1"/>` + m(`M${x} 13h6M${x} 21h6M${x} 29h6`);

  const PICTOS = {
    "presse-pectorale": m("M9 8l3 28M7 36h18M16 36v8M9 44h16M32 21l6-8") + pile(38)
      + f("M14 15l1.5 17M15.5 32H26l2 10M14.5 19.5l9 1.5H33") + tete(13, 10) + vise(18.5, 20.5, 3.2, 2.4),
    "ecarte": m("M7 5v14M41 5v14M15 35h18M24 35v9") + f("M24 14v19M24 33l-5 11M24 33l5 11M23 18l-9-1-5-8M25 18l9-1 5-8")
      + tete(24, 9) + vise(20.5, 20.5, 2.8, 2.2) + vise(27.5, 20.5, 2.8, 2.2),
    "tirage-vertical": m("M9 34h15M17 34v10M10 44h15M22 28h6M31 3v9M21 12h18") + pile(40)
      + f("M15 19l1 14M16 33h10l1.5 10M15.5 22l7-6 6.5-4") + tete(15, 14) + vise(13.2, 25, 2.2, 4.2),
    "tirage-horizontal": m("M5 34h15M12 34v10M5 44h15M34 29v13M30 22h9") + pile(39)
      + f("M11 17l2 16M13 33l11-3 9 4M12.5 21l8 3.5 9.5-2.5") + tete(10.5, 12) + vise(9.6, 23, 2.2, 4.2),
    "presse-cuisses": m("M5 38l8-16M5 38h13M11 38v6M5 44h13M31.5 23l4.5 15M36 44h8M40 31v13")
      + f("M12.5 23l3.5 13M16 36l9-10 9 5") + tete(10, 18) + vise(20.5, 31, 4.4, 2.1, -48),
    "leg-extension": m("M8 32l-1-20M8 32h14M15 32v12M8 44h15") + `<circle class="pm" cx="35" cy="29.5" r="2.6"/>`
      + f("M10.5 14l.5 16M11 30h12l10-3M10.8 18l5 6") + tete(10, 9) + vise(17, 28, 4.6, 2.1, -2),
    "poulie-triceps": `<circle class="pm" cx="34" cy="5.5" r="2.2"/>` + m("M34 8v13M34 21l-2 9M30 30h4")
      + f("M22 14v16M22 30l-3 14M22 30l4 14M22.4 17.5l1.6 8.5 8 4") + tete(22, 9) + vise(21.2, 21.5, 1.9, 3.6),
    "curl": m("M26.5 13v9M30.5 13v9M26.5 17.5h4M10 44h22")
      + f("M18 14v16M18 30l-3 14M18 30l4 14M18.4 17.5l1.1 8.5 8.5-8") + tete(18, 9) + vise(20.4, 21.5, 1.9, 3.4),
    "dips": m("M6 27h36M11 27v17M37 27v17")
      + f("M24 13v15M24 28l-3 8 5 5M24.2 16l3 10.5") + tete(24, 8) + vise(26, 18.5, 2.2, 2.8),
    "developpe-couche": m("M5 31h33M9 31v10M33 31v10M9 12h14M10 8.5v7M22 8.5v7")
      + f("M12.5 28H28M28 28h7l2 13M16.5 27V15") + tete(8.5, 27) + vise(18, 25.5, 3.2, 2.1),
    "developpe-epaules": m("M9 36V12M9 36h16M17 36v8M10 44h15M12 4h16M13 1.5v5M27 1.5v5")
      + f("M14 16l1 18M15 34h10l1.5 9M14.4 18.5l5.6-6.5 1-7") + tete(13.5, 11) + vise(14.6, 18.4, 2.6, 2.6),
    "abdos": m("M4 39h40") + f("M14.5 26q5.5 9 14 9M28.5 35l6-9 6 9") + tete(12, 22) + vise(20.5, 32, 3.8, 2, 22),
  };

  /* Libellé lu par les lecteurs d'écran : le nom de la machine suffit, le picto est décoratif. */
  window.picto = (id, grand) => `<span class="picto${grand ? " picto--grand" : ""}"><svg viewBox="0 0 48 48" aria-hidden="true">${PICTOS[id] || PICTOS.curl}</svg></span>`;
  window.PICTOS = PICTOS;
})();
