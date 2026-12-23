/**
 * Trame de Léa (docs/design/commun.js, fonction trame) : l'aplat rouge qui se dissout en points.
 * Dessin pur sur un canvas, réglé écran par écran.
 */
export interface TrameOptions {
  /** y de départ des points ; par défaut le bas de l'aplat rouge (.zone-rouge__aplat) voisin. */
  haut?: number;
  /** Hauteur sur laquelle les points rétrécissent, selon x et la largeur ; 0 = pas de points. */
  portee?: (x: number, w: number) => number;
  rMax?: number;
  pas?: number;
  /** Ombre en points sous les pieds (corps). */
  pieds?: { x: number; rx: number; bas: number; ry: number } | null;
  /** Points gris fins sous la trame (décor). */
  gris?: boolean;
  grisJusqua?: number;
}

const PAS = 11;
const R_MAX = 6.4;
const PORTEE = 135;
const DPR_MAX = 3;

const cssVar = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

export function dessinerTrame(canvas: HTMLCanvasElement, o: TrameOptions = {}): void {
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  const g = canvas.getContext('2d');
  if (!w || !h || !g) return;
  const d = Math.min(devicePixelRatio || 1, DPR_MAX);
  canvas.width = w * d;
  canvas.height = h * d;
  g.setTransform(d, 0, 0, d, 0, 0);
  const aplat = canvas.parentElement?.querySelector('.zone-rouge__aplat');
  const y0 = o.haut ?? aplat?.getBoundingClientRect().height ?? 0;
  const pas = o.pas ?? PAS;
  const rMax = o.rMax ?? R_MAX;
  const portee = o.portee ?? (() => PORTEE);
  const rouge = cssVar('--c-rouge');
  const gris = cssVar('--p-gris');
  const ombre = cssVar('--p-ombre');
  const rond = (x: number, y: number, r: number, c: string) => {
    g.fillStyle = c;
    g.beginPath();
    g.arc(x, y, r, 0, 7);
    g.fill();
  };
  for (let j = 0, y = y0 - 1; y < h; j++, y += pas * 0.5) {
    for (let x = (j % 2) * (pas / 2); x < w + pas; x += pas) {
      const vague = 1 + 0.32 * Math.sin(x * 0.021 + 1.1) + 0.2 * Math.sin(x * 0.053 + y * 0.03);
      const pr = portee(x, w) * vague;
      // Portée nulle : zone unie, aucun point sous l'aplat.
      const r = pr > 0 ? rMax * (1 - (y - y0) / pr) : y < y0 ? rMax : 0;
      const p = o.pieds ? Math.hypot((x - w * o.pieds.x) / (w * o.pieds.rx), (y - h + o.pieds.bas) / o.pieds.ry) : 9;
      if (r > 0.7) rond(x, y, r, rouge);
      else if (p < 1) rond(x, y, 1 + 3.4 * (1 - p), ombre);
      else if (o.gris !== false && j % 2 === 0 && y < (o.grisJusqua ?? h)) rond(x, y, 0.9, gris);
    }
  }
}
