// Captures de la démo à 390 px, thèmes sombre et clair, avec le Chrome installé (pas de navigateur téléchargé).
// Usage : python3 -m http.server 8765 (depuis docs/design/3d) puis node scripts/captures.mjs
import { chromium } from 'playwright-core';

const BASE = process.env.DEMO_URL ?? 'http://localhost:8765/demo/index.html';
const LARGEUR = 390;
const VUES = [
  { nom: 'haltere', selecteur: '#haltere', params: '' },
  { nom: 'corps-face-pecs', selecteur: '#corps', params: 'groupe=Pecs' },
  { nom: 'corps-dos-grand-dorsal', selecteur: '#corps', params: 'groupe=Dos' },
];

const navigateur = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal'] });
try {
  for (const theme of ['sombre', 'clair']) {
    const page = await navigateur.newPage({ viewport: { width: LARGEUR, height: 844 }, deviceScaleFactor: 2 });
    page.on('pageerror', (e) => console.error('erreur page :', e.message));
    for (const v of VUES) {
      await page.goto(`${BASE}?theme=${theme}&${v.params}`);
      await page.waitForSelector('body[data-pret="oui"]', { timeout: 30000 });
      await page.waitForTimeout(300);
      const section = page.locator(v.selecteur).locator('xpath=ancestor::section');
      await section.screenshot({ path: `captures/${v.nom}-${theme}.png` });
    }
    await page.goto(`${BASE}?theme=${theme}`);
    await page.waitForSelector('body[data-pret="oui"]');
    await page.waitForTimeout(300);
    await page.screenshot({ path: `captures/page-complete-${theme}.png`, fullPage: true });
    await page.close();
  }
} finally {
  await navigateur.close();
}
