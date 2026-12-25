// Icônes de l'app installée, générées depuis un SVG (public/icon.svg par défaut), sans dépendance :
// Chrome sans tête fait le rendu. Quand Léa livre la vraie icône (MAEL-474), remplacer public/icon.svg
// puis relancer `npm run icones -w front`.
// Usage : node scripts/icones.mjs [icone.svg]   (CHROME=… pour un autre chemin de Chrome)
//
// Sorties dans public/icons/ :
//   icon-192.png, icon-512.png          purpose « any » : le SVG tel quel (transparence gardée)
//   maskable-192.png, maskable-512.png  purpose « maskable » : fond plein, dessin dans la zone sûre (80 %)
//   apple-touch-icon-180.png            iPhone : fond plein, sans transparence (iOS la remplit de noir)
//   favicon-32.png                      onglet des navigateurs sans favicon SVG
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ICI = dirname(fileURLToPath(import.meta.url));
const SOURCE = resolve(process.argv[2] ?? join(ICI, '../public/icon.svg'));
const SORTIE = join(ICI, '../public/icons');
const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
// Fond de l'app (vite.config.ts) : derrière les icônes qui ne doivent pas être transparentes.
const FOND = '#120f0e';

// taille : côté en px ; dessin : part du côté occupée par le SVG ; fond : null = transparent.
const ICONES = [
  { nom: 'icon-192.png', taille: 192, dessin: 1, fond: null },
  { nom: 'icon-512.png', taille: 512, dessin: 1, fond: null },
  // Zone sûre maskable : cercle de 80 % du côté ; un carré inscrit y tient à 0,8 / √2 ≈ 0,57.
  // 0,7 laisse les coins du dessin légèrement rognés par un masque rond, jamais son centre.
  { nom: 'maskable-192.png', taille: 192, dessin: 0.7, fond: FOND },
  { nom: 'maskable-512.png', taille: 512, dessin: 0.7, fond: FOND },
  { nom: 'apple-touch-icon-180.png', taille: 180, dessin: 1, fond: FOND },
  { nom: 'favicon-32.png', taille: 32, dessin: 1, fond: null },
];

const svg = readFileSync(SOURCE, 'utf8');
if (!svg.includes('<svg')) throw new Error(`${SOURCE} n'est pas un SVG`);
const donnees = `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;

mkdirSync(SORTIE, { recursive: true });
const temp = mkdtempSync(join(tmpdir(), 'icones-'));
try {
  for (const { nom, taille, dessin, fond } of ICONES) {
    const cote = Math.round(taille * dessin);
    const page = join(temp, `${nom}.html`);
    writeFileSync(
      page,
      `<!doctype html><html><body style="margin:0;width:${taille}px;height:${taille}px;display:grid;place-items:center;background:${fond ?? 'transparent'}">` +
        `<img src="${donnees}" width="${cote}" height="${cote}" style="display:block"></body></html>`,
    );
    execFileSync(CHROME, [
      '--headless=new',
      '--virtual-time-budget=3000',
      '--disable-gpu',
      '--hide-scrollbars',
      '--force-device-scale-factor=1',
      `--default-background-color=${fond ? 'ff' : '00'}000000`,
      `--window-size=${taille},${taille}`,
      `--screenshot=${join(SORTIE, nom)}`,
      `file://${page}`,
    ], { stdio: 'ignore' });
    console.log(`public/icons/${nom} (${taille} px)`);
  }
} finally {
  rmSync(temp, { recursive: true, force: true });
}
