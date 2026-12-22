// Captures de la fiche machine 3D à 390 px, sombre et clair : écran entier + scène de face, de dos, de trois quarts.
// Usage : npm run serve (autre terminal) puis node scripts/captures-fiche.mjs
import { chromium } from 'playwright-core';

const BASE = process.env.DEMO_URL ?? 'http://localhost:8765/demo/fiche-machine-3d.html';
const VUES = [
  { nom: 'ecran', angle: null },
  { nom: 'face', angle: 0 },
  { nom: 'dos', angle: Math.PI },
  { nom: 'trois-quarts', angle: 0.75 },
];

const navigateur = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal'] });
try {
  const page = await navigateur.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  page.on('pageerror', (e) => console.error('erreur page :', e.message));
  for (const theme of ['sombre', 'clair']) {
    for (const v of VUES) {
      const angle = v.angle === null ? '' : `&angle=${v.angle}`;
      await page.goto(`${BASE}?theme=${theme}${angle}`);
      await page.waitForSelector('body[data-pret="oui"]', { timeout: 30000 });
      await page.waitForTimeout(400);
      const cible = v.angle === null ? page : page.locator('#scene');
      await cible.screenshot({ path: `captures/fiche-${v.nom}-${theme}.png` });
    }
  }
  // Exercice de dos : orientation de départ automatique vers le grand dorsal.
  for (const theme of ['sombre', 'clair']) {
    await page.goto(`${BASE}?theme=${theme}&principal=lats&secondaires=biceps,traps,shoulders&legende=Grand dorsal|Biceps, trapèzes, épaules`);
    await page.waitForSelector('body[data-pret="oui"]', { timeout: 30000 });
    await page.waitForTimeout(400);
    await page.locator('#scene').screenshot({ path: `captures/fiche-tirage-vertical-${theme}.png` });
  }
  await page.goto(`${BASE}?sans3d`);
  await page.waitForSelector('body[data-pret="oui"]');
  await page.locator('#scene').screenshot({ path: 'captures/fiche-secours-2d-sombre.png' });
} finally {
  await navigateur.close();
}
