// Planches maquette (gauche) / intégration (droite), une par capture de l'app.
import { existsSync, mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
const [BRUT, MAQ, OUT] = process.argv.slice(2);
mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' });
const page = await browser.newPage({ deviceScaleFactor: 1 });
let n = 0;
for (const f of readdirSync(BRUT).filter((x) => x.endsWith('.png')).sort()) {
  const w = f.includes('-360-') ? 360 : 390;
  const maq = `${MAQ}/${f}`;
  const col = (src, titre) => `<figure><figcaption>${titre}</figcaption><img src="data:image/png;base64,${readFileSync(src).toString('base64')}" width="${w}"></figure>`;
  await page.setViewportSize({ width: (existsSync(maq) ? 2 : 1) * w + 48, height: 400 });
  await page.setContent(`<style>body{margin:0;padding:12px 16px;display:flex;gap:16px;font:600 14px system-ui;background:#888}figure{margin:0}figcaption{margin-bottom:6px}img{display:block}</style>
    ${existsSync(maq) ? col(maq, 'Maquette v4 (Léa)') : ''}${col(`${BRUT}/${f}`, `Intégration — ${f.replace('.png', '')}`)}`);
  await page.waitForLoadState('load');
  await page.screenshot({ path: `${OUT}/${f}`, fullPage: true });
  n++;
}
await browser.close();
console.log(`${n} planches`);
