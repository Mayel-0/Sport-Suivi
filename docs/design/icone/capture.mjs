// Planche PNG des icônes (Léa, MAEL-474). Depuis docs/design :
//   python3 -m http.server 8791 --bind 127.0.0.1   puis   node icone/capture.mjs
// PLAYWRIGHT_CORE : chemin du paquet playwright-core si absent du projet.
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const OUT = new URL('./', import.meta.url).pathname;
const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' });
for (const [q, nom] of [['', 'planche'], ['?v=2', 'planche-haltere']]) for (const dpr of [1, 2]) {
  const p = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: dpr });
  await p.goto(`http://127.0.0.1:8791/icone/planche.html${q}`);
  await p.waitForFunction(() => document.body.dataset.pret === 'oui');
  await p.waitForTimeout(300);
  await p.screenshot({ path: `${OUT}${nom}${dpr === 2 ? '@2x' : ''}.png`, fullPage: true });
  await p.close();
}
await browser.close();
console.log('ok');
