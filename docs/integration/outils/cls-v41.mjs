// Squelettes (MAEL-473) : décalage à l'arrivée des données (CLS) et règle des 150 ms, écran par écran.
// L'API de l'écran est retardée ; on additionne les layout-shift (hors geste récent) du chargement à 1 s après l'arrivée.
// Usage : node cls-v41.mjs <fichier.md>  (app sur :5471, compte CAPTURES_EMAIL)
import { writeFileSync } from 'node:fs';
import { chromium } from 'playwright-core';

// Build de production (vite preview) : en dev, la CSS injectée après coup fausse la mesure.
const APP = process.env.CLS_APP ?? 'http://localhost:5472';
const ORIGINE = 'http://localhost:5471'; // APP_ORIGIN du back local
const RETARDS = [800, 100]; // squelette vu / réponse plus rapide que 150 ms
const ECRANS = [
  ['accueil', '/', /\/api\/workouts(\/suggestion|\?limit=5$)/],
  ['catalogue', '/exercices', /\/api\/exercises\?/],
  ['fiche', '/exercices/386', /\/api\/exercises\/\d+(\/stats)?$/],
  ['historique', '/historique', /\/api\/workouts\?/],
  ['detail', null, /\/api\/workouts\/[0-9a-f-]{36}$/],
  // Séance restée ouverte sur le serveur : sa réponse arrive après la proposition (bloc « Reprendre »).
  ['accueil-reprise', '/', /\/api\/workouts\?active=true/],
];
const OUVERTE = { items: [{ id: '00000000-0000-4000-8000-000000000009', startedAt: new Date(Date.now() - 3_600_000).toISOString(), finishedAt: null, note: null, exerciseCount: 1, split: null, hasPr: false }], total: 1 };

const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' });
// Service worker bloqué : sinon il répond depuis son cache et le retard de l'API n'est pas appliqué.
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, colorScheme: 'dark', serviceWorkers: 'block' });
await ctx.addInitScript(() => {
  window.__cls = 0;
  window.__bouge = [];
  window.__sqVu = false;
  new PerformanceObserver((l) => {
    for (const e of l.getEntries()) {
      if (e.hadRecentInput) continue;
      window.__cls += e.value;
      window.__bouge.push(`${Math.round(e.startTime)} ms ${e.value.toFixed(4)} ${e.sources.map((s) => s.node?.className || s.node?.nodeName).join(', ')}`);
    }
  }).observe({ type: 'layout-shift', buffered: true });
  // Une barre de squelette réellement visible (pas l'état « attente ») à un moment quelconque.
  const voir = () => {
    if (document.querySelector('.sq:not(.sq--attente)')) window.__sqVu = true;
    requestAnimationFrame(voir);
  };
  requestAnimationFrame(voir);
});
const headers = { Origin: ORIGINE };
await ctx.request.post(`${APP}/api/auth/login`, { headers, data: { email: process.env.CAPTURES_EMAIL, password: process.env.CAPTURES_MDP } });
const seances = await (await ctx.request.get(`${APP}/api/workouts?limit=1`)).json();
const lignes = [];
for (const [nom, chemin, motif] of ECRANS) {
  for (const retard of RETARDS) {
    const page = await ctx.newPage();
    await page.route(motif, async (r) => {
      await new Promise((ok) => setTimeout(ok, retard));
      if (nom === 'accueil-reprise') return r.fulfill({ json: OUVERTE }).catch(() => {});
      await r.continue().catch(() => {});
    });
    await page.goto(APP + (chemin ?? `/historique/${seances.items[0].id}`));
    await page.waitForTimeout(retard + 1500);
    const { cls, vu, reste, bouge } = await page.evaluate(() => ({ cls: window.__cls, vu: window.__sqVu, reste: document.querySelectorAll('.sq').length, bouge: window.__bouge }));
    if (bouge.length) console.error(nom, retard, bouge.join(' | '));
    lignes.push(`| ${nom} | ${retard} ms | ${vu ? 'oui' : 'non'} | ${reste} | ${cls.toFixed(4)} |`);
    await page.close();
  }
}
// Détail ouvert depuis l'historique (parcours réel) : le gabarit reprend le nombre d'exercices de la ligne.
{
  const page = await ctx.newPage();
  await page.goto(`${APP}/historique`);
  await page.locator('.seances a').first().waitFor();
  await page.route(/\/api\/workouts\/[0-9a-f-]{36}$/, async (r) => {
    await new Promise((ok) => setTimeout(ok, 800));
    await r.continue().catch(() => {});
  });
  await page.evaluate(() => { window.__cls = 0; window.__sqVu = false; window.__bouge = []; });
  await page.locator('.seances a').first().click();
  await page.waitForTimeout(2300);
  const { cls, vu, bouge } = await page.evaluate(() => ({ cls: window.__cls, vu: window.__sqVu, bouge: window.__bouge }));
  if (bouge.length) console.error('detail depuis historique', bouge.join(' | '));
  lignes.push(`| detail, depuis l'historique | 800 ms | ${vu ? 'oui' : 'non'} | 0 | ${cls.toFixed(4)} |`);
  await page.close();
}
// Données en cache : retour sur le catalogue par la navigation de l'app, réponse retardée de 800 ms.
const page = await ctx.newPage();
await page.goto(`${APP}/exercices`);
await page.locator('.liste a').first().waitFor();
await page.route(/\/api\/exercises\?/, async (r) => {
  await new Promise((ok) => setTimeout(ok, 800));
  await r.continue().catch(() => {});
});
await page.getByRole('link', { name: 'Historique' }).click();
await page.locator('.seances a').first().waitFor();
await page.evaluate(() => { window.__sqVu = false; });
await page.getByRole('link', { name: 'Exercices' }).click();
await page.waitForTimeout(1500);
const cache = await page.evaluate(() => window.__sqVu);
lignes.push(`| catalogue, en cache | 800 ms | ${cache ? 'oui' : 'non'} | – | – |`);
await browser.close();
writeFileSync(process.argv[2], `| Écran | Réponse API | Squelette vu | Barres restantes | CLS |\n|---|---|---|---|---|\n${lignes.join('\n')}\n`);
console.log(lignes.join('\n'));
