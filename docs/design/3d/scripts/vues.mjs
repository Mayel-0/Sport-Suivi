// Vérification : face, dos, trois quarts avant et arrière, à 390 px, clair et sombre (2×2 vues).
import { chromium } from 'playwright-core';
import sharp from 'sharp';
const VUES = [['face', 0], ['trois-quarts-avant', 0.785], ['dos', 3.142], ['trois-quarts-dos', 2.356]];
const L = 195, H = 400, S = 2;
const nav = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal'] });
const page = await nav.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: S });
for (const theme of ['clair', 'sombre']) {
  const images = [];
  for (const [, a] of VUES) {
    await page.goto(`http://localhost:8765/demo/essai-corps.html?theme=${theme}&w=${L}&h=${H}&angle=${a}`);
    await page.waitForSelector('body[data-pret="oui"]', { timeout: 30000 });
    await page.waitForTimeout(150);
    images.push(await page.locator('#corps').screenshot());
  }
  await sharp({ create: { width: 390 * S, height: 2 * H * S, channels: 3, background: theme === 'clair' ? '#f3f2f0' : '#120f0e' } })
    .composite(images.map((input, k) => ({ input, left: (k % 2) * L * S, top: Math.floor(k / 2) * H * S })))
    .png().toFile(`captures/verif-trous-${theme}.png`);
}
await nav.close();
