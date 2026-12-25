// Zones sûres de l'app installée (MAEL-480) : encoche et barre d'accueil d'un iPhone simulées par Chrome
// (Emulation.setSafeAreaInsetsOverride). Chrome de bureau n'émule pas le mode standalone lui-même : seules les
// zones sûres sont simulées, comme sur l'app installée. Aucun bouton ni lien ne doit passer sous
// la barre d'état (haut) ou la barre d'accueil (bas). Sort en erreur sinon.
// Usage : CAPTURES_EMAIL=… CAPTURES_MDP=… node pwa-zones-sures.mjs [dossier de captures]
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright-core';

const APP = 'http://localhost:5471';
const OUT = process.argv[2];
if (OUT) mkdirSync(OUT, { recursive: true });
// iPhone 15 en portrait, app installée : barre d'état 59 px, barre d'accueil 34 px.
const ZONES = { top: 59, bottom: 34, left: 0, right: 0 };
const ECRANS = ['/', '/exercices', '/historique', '/profil', '/profil/poids'];

const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'fr-FR', colorScheme: 'dark' });
const page = await ctx.newPage();
const cdp = await ctx.newCDPSession(page);
await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: ZONES });

await page.goto(`${APP}/login`);
await page.getByLabel('Email').fill(process.env.CAPTURES_EMAIL);
await page.locator('input[type=password]').fill(process.env.CAPTURES_MDP);
await page.locator('button[type=submit]').click();
await page.waitForURL((u) => !u.pathname.startsWith('/login'));

let fautes = 0;
for (const ecran of ECRANS) {
  await page.goto(APP + ecran);
  await page.waitForTimeout(1_500);
  // Encoche bien simulée : la variable --haut de l'app (max(zone sûre, 16 px)) vaut 59 px.
  const haut = await page.evaluate(() => {
    const t = document.createElement('div');
    t.style.cssText = 'position:fixed;height:var(--haut)';
    document.body.append(t);
    const v = t.getBoundingClientRect().height;
    t.remove();
    return v;
  });
  if (haut !== ZONES.top) throw new Error(`Zone sûre non simulée (--haut = ${haut} px)`);
  // Éléments touchables visibles dans la fenêtre (le contenu qui défile n'est mesuré qu'en haut de page).
  const hors = await page.evaluate(({ top, bottom }) => {
    const h = innerHeight;
    const fixe = (el) => {
      for (let e = el; e; e = e.parentElement) if (['fixed', 'sticky'].includes(getComputedStyle(e).position)) return true;
      return false;
    };
    return [...document.querySelectorAll('a, button, input, select, [role=button]')]
      .filter((el) => el.checkVisibility?.() !== false)
      .map((el) => ({ el, r: el.getBoundingClientRect() }))
      .filter(({ r }) => r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < h)
      // Haut de page (avant défilement) : rien sous la barre d'état. Bas : seulement ce qui reste fixé à
      // l'écran (barre basse, bouton d'action) ; le contenu qui défile remonte au-dessus de la barre d'accueil.
      .filter(({ el, r }) => r.top < top || (r.bottom > h - bottom && fixe(el)))
      .map(({ el, r }) => `${el.tagName.toLowerCase()} « ${(el.textContent || el.getAttribute('aria-label') || '').trim().slice(0, 30)} » ${Math.round(r.top)}–${Math.round(r.bottom)}`);
  }, ZONES);
  if (OUT) await page.screenshot({ path: join(OUT, `zones-sures${ecran.replaceAll('/', '-') || '-accueil'}.png`) });
  console.log(`${hors.length ? '✗' : '✓'} ${ecran}${hors.length ? ` : ${hors.join(' ; ')}` : ''}`);
  fautes += hors.length;
}
await browser.close();
if (fautes) process.exit(1);
