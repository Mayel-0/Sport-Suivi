// Icônes de l'app installée (icône A2 de Léa, MAEL-474), générées depuis trois SVG, sans dépendance :
// Chrome sans tête fait le rendu. Sources dans front/icones/ (copie de docs/design/icone/a2-haltere-trame/) :
//   icone.svg           plein bord, 512 × 512 : purpose « any » et apple-touch-icon
//   icone-maskable.svg  zone sûre déjà dessinée par Léa : purpose « maskable », rendu plein cadre
//   favicon.svg         simplifié pour 32 px : onglet (copié dans public/) et favicon-32.png
// Usage : npm run icones -w front   (CHROME=… pour un autre chemin de Chrome)
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ICI = dirname(fileURLToPath(import.meta.url));
const SOURCES = join(ICI, '../icones');
const PUBLIC = join(ICI, '../public');
const SORTIE = join(PUBLIC, 'icons');
const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

// Chaque SVG est rendu plein cadre, tel que Léa l'a dessiné (aucune réduction, aucun bord ajouté).
const ICONES = [
  { nom: 'icon-192.png', taille: 192, source: 'icone.svg' },
  { nom: 'icon-512.png', taille: 512, source: 'icone.svg' },
  { nom: 'maskable-192.png', taille: 192, source: 'icone-maskable.svg' },
  { nom: 'maskable-512.png', taille: 512, source: 'icone-maskable.svg' },
  { nom: 'apple-touch-icon-180.png', taille: 180, source: 'icone.svg' },
  { nom: 'favicon-32.png', taille: 32, source: 'favicon.svg' },
];

function enDonnees(fichier) {
  const svg = readFileSync(join(SOURCES, fichier), 'utf8');
  if (!svg.includes('<svg')) throw new Error(`${fichier} n'est pas un SVG`);
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;
}

mkdirSync(SORTIE, { recursive: true });
copyFileSync(join(SOURCES, 'favicon.svg'), join(PUBLIC, 'favicon.svg'));
const temp = mkdtempSync(join(tmpdir(), 'icones-'));
try {
  for (const { nom, taille, source } of ICONES) {
    const page = join(temp, `${nom}.html`);
    writeFileSync(
      page,
      `<!doctype html><html><body style="margin:0;width:${taille}px;height:${taille}px;overflow:hidden">` +
        `<img src="${enDonnees(source)}" width="${taille}" height="${taille}" style="display:block"></body></html>`,
    );
    execFileSync(CHROME, [
      '--headless=new',
      '--virtual-time-budget=3000',
      '--disable-gpu',
      '--hide-scrollbars',
      '--force-device-scale-factor=1',
      `--window-size=${taille},${taille}`,
      `--screenshot=${join(SORTIE, nom)}`,
      `file://${page}`,
    ], { stdio: 'ignore' });
    console.log(`public/icons/${nom} (${taille} px, ${source})`);
  }
  console.log('public/favicon.svg');
} finally {
  rmSync(temp, { recursive: true, force: true });
}
