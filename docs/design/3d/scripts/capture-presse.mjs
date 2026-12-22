// Capture de l'essai de presse pectorale 3D dans la scène de la fiche (sombre et clair).
import { chromium } from 'playwright-core';
const BASE = process.env.DEMO_URL ?? 'http://localhost:8765/demo/fiche-machine-3d.html';
const b = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal'] });
try {
  const p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  for (const theme of ['sombre', 'clair']) {
    await p.goto(`${BASE}?theme=${theme}&modele=presse-pectorale&principal=coussins&secondaires=&angle=0.6`);
    await p.waitForSelector('body[data-pret="oui"]', { timeout: 30000 });
    await p.waitForTimeout(400);
    await p.locator('#scene').screenshot({ path: `captures/essai-presse-${theme}.png` });
  }
} finally { await b.close(); }
