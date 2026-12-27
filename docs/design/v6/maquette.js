// Maquettes v6 (MAEL-482) : thème et trame. Copie figée des écrans de l'app : seul le dessin de la trame
// (front/src/ui/dessinTrame.ts, mêmes réglages) est rejoué ici, à chaque changement de taille.
// ?theme=sombre | clair force le thème, sinon celui de l'appareil.
(() => {
  const q = new URLSearchParams(location.search);
  const sombre = () => (q.get('theme') ?? (matchMedia('(prefers-color-scheme: dark)').matches ? 'sombre' : 'clair')) === 'sombre';
  document.documentElement.dataset.theme = sombre() ? 'sombre' : 'clair';

  const TRAME_FIN = 0.54;
  const REGLAGES = {
    courte: { portee: () => 22, rMax: 5.6, gris: false },
    seance: { portee: () => 26, rMax: 5.6, gris: false },
    marque: { portee: () => 92, rMax: 7, grisJusqua: 1e4 },
    accueil: { portee: (x, w) => (x < w * 0.45 ? 1 : Math.max(0.14, 1 - (x / w - 0.45) * 8)) * 120, pieds: { x: 0.28, rx: 0.25, bas: 14, ry: 20 } },
    fiche: { portee: (x, w) => Math.min(1, Math.max(0, (TRAME_FIN - x / w) / 0.06)) * 135, pieds: { x: 0.28, rx: 0.25, bas: 16, ry: 26 } },
  };
  const css = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();

  function dessiner(canvas, o) {
    const w = canvas.clientWidth, h = canvas.clientHeight, g = canvas.getContext('2d');
    if (!w || !h || !g) return;
    const d = Math.min(devicePixelRatio || 1, 3);
    canvas.width = w * d; canvas.height = h * d; g.setTransform(d, 0, 0, d, 0, 0);
    const aplat = canvas.parentElement.querySelector('.zone-rouge__aplat');
    const y0 = aplat ? aplat.getBoundingClientRect().height : 0;
    const pas = 11, rMax = o.rMax ?? 6.4, portee = o.portee ?? (() => 135);
    const rouge = css('--c-rouge'), gris = css('--p-gris'), ombre = css('--p-ombre');
    const rond = (x, y, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
    for (let j = 0, y = y0 - 1; y < h; j++, y += pas * 0.5) {
      for (let x = (j % 2) * (pas / 2); x < w + pas; x += pas) {
        const vague = 1 + 0.32 * Math.sin(x * 0.021 + 1.1) + 0.2 * Math.sin(x * 0.053 + y * 0.03);
        const pr = portee(x, w) * vague;
        const r = pr > 0 ? rMax * (1 - (y - y0) / pr) : y < y0 ? rMax : 0;
        const p = o.pieds ? Math.hypot((x - w * o.pieds.x) / (w * o.pieds.rx), (y - h + o.pieds.bas) / o.pieds.ry) : 9;
        if (r > 0.7) rond(x, y, r, rouge);
        else if (p < 1) rond(x, y, 1 + 3.4 * (1 - p), ombre);
        else if (o.gris !== false && j % 2 === 0 && y < (o.grisJusqua ?? h)) rond(x, y, 0.9, gris);
      }
    }
  }
  const tout = () => document.querySelectorAll('canvas.trame').forEach((c) => dessiner(c, REGLAGES[c.dataset.trame] ?? REGLAGES.courte));
  addEventListener('DOMContentLoaded', () => {
    tout();
    const ro = new ResizeObserver(tout);
    document.querySelectorAll('canvas.trame').forEach((c) => ro.observe(c));
    document.fonts?.ready.then(tout);
  });
})();
