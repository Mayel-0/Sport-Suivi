/* Commun aux maquettes Sport-Suivi (Léa, MAEL-463). Script classique, chargé dans <head>.
   - Thème : ?theme=sombre|clair, sinon le choix du profil (localStorage), sinon le système.
   - trame(canvas, réglages) : l'aplat rouge qui se dissout en points, repris de la fiche validée. */
(function () {
  const racine = document.documentElement;
  const CLE = "sport-suivi-theme";
  const sombreSysteme = () => matchMedia("(prefers-color-scheme: dark)").matches;
  const choix = new URLSearchParams(location.search).get("theme") || localStorage.getItem(CLE) || "systeme";
  const appliquer = (c) => {
    racine.dataset.choix = c;
    racine.dataset.theme = c === "systeme" ? (sombreSysteme() ? "sombre" : "clair") : c;
  };
  appliquer(choix);

  const css = (n) => getComputedStyle(racine).getPropertyValue(n).trim();

  /* Réglages : haut (y de départ des points, défaut : --rouge du parent), portee(x, w) en px,
     rMax, pas, pieds {x, rx, bas, ry} pour l'ombre, gris (points fins), grisJusqua (y max). */
  function trame(t, o = {}) {
    const w = t.clientWidth, h = t.clientHeight, d = Math.min(devicePixelRatio, 3), g = t.getContext("2d");
    if (!w || !h) return;
    t.width = w * d; t.height = h * d; g.setTransform(d, 0, 0, d, 0, 0);
    const y0 = o.haut ?? parseFloat(getComputedStyle(t.parentNode).getPropertyValue("--rouge"));
    const pas = o.pas || 11, rMax = o.rMax || 6.4, portee = o.portee || (() => 135);
    const rouge = css("--c-rouge"), gris = css("--p-gris"), ombre = css("--p-ombre");
    const rond = (x, y, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
    for (let j = 0, y = y0 - 1; y < h; j++, y += pas * .5) for (let x = (j % 2) * pas / 2; x < w + pas; x += pas) {
      const vague = 1 + .32 * Math.sin(x * .021 + 1.1) + .2 * Math.sin(x * .053 + y * .03);
      const r = rMax * (1 - (y - y0) / (portee(x, w) * vague));
      const p = o.pieds ? Math.hypot((x - w * o.pieds.x) / (w * o.pieds.rx), (y - h + o.pieds.bas) / o.pieds.ry) : 9;
      if (r > .7) rond(x, y, r, rouge);
      else if (p < 1) rond(x, y, 1 + 3.4 * (1 - p), ombre);
      else if (o.gris !== false && j % 2 === 0 && y < (o.grisJusqua ?? h)) rond(x, y, .9, gris);
    }
  }

  /* Redessine quand le thème change (profil, captures) ou quand la taille change. */
  function suivre(fn, el) {
    new MutationObserver(fn).observe(racine, { attributes: true, attributeFilter: ["data-theme"] });
    if (el) new ResizeObserver(fn).observe(el);
    matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => { if (racine.dataset.choix === "systeme") appliquer("systeme"); });
  }

  function choisirTheme(c) { localStorage.setItem(CLE, c); appliquer(c); }

  document.addEventListener("click", (e) => { if (e.target.closest('a[href="#"]')) e.preventDefault(); });
  const pret = () => document.fonts.ready.then(() => { document.body.dataset.pret = "oui"; });
  const etat = new URLSearchParams(location.search).get("etat") || "";

  window.SS = { css, trame, suivre, choisirTheme, pret, etat };
})();
