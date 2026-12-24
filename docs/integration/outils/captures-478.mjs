// Captures MAEL-478 (séries guidées, drop set, doré, bilan) : 390 × 844, thème sombre puis clair.
// Usage : CAPTURES_EMAIL=… CAPTURES_MDP=… node captures-478.mjs <dossier>
import { randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright-core';

const APP = 'http://localhost:5471';
const OUT = process.argv[2] ?? 'captures-478';
const EXO = 399; // Presse à pectoraux : déjà faite dans seed.mjs (dernière fois, PR, cran de 2,5 kg)
mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' });

for (const theme of ['sombre', 'clair']) {
  const ctx = await browser.newContext({ locale: 'fr-FR', extraHTTPHeaders: { Origin: APP }, viewport: { width: 390, height: 844 }, colorScheme: theme === 'sombre' ? 'dark' : 'light' });
  await ctx.request.post(`${APP}/api/auth/login`, { data: { email: process.env.CAPTURES_EMAIL, password: process.env.CAPTURES_MDP } });
  await ctx.route('**/assets/corps-*.glb', (r) => r.abort());
  const page = await ctx.newPage();
  const shot = async (nom, fullPage = false) => {
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(600);
    await page.screenshot({ path: `${OUT}/${nom}-390-${theme}.png`, fullPage });
  };
  await page.goto(`${APP}/`);
  await page.waitForLoadState('networkidle');
  const id = randomUUID();
  await page.request.post(`${APP}/api/workouts`, { data: { id, startedAt: new Date(Date.now() - 42 * 60_000).toISOString() } });
  for (const exerciseId of [EXO, 386]) await page.request.post(`${APP}/api/workouts/${id}/exercises`, { data: { id: randomUUID(), exerciseId } });
  await page.goto(`${APP}/seance/${id}`);
  await page.getByRole('group', { name: 'Tes séries' }).waitFor();
  await page.waitForLoadState('networkidle');
  await shot('seance-type');

  await page.getByRole('button', { name: 'Progressif' }).click();
  await page.getByRole('button', { name: /^Valider \d/ }).click();
  await page.getByText(/^Proposé/).waitFor();
  await shot('seance-propose');

  // Charge au-dessus de tout ce qui est déjà en base : PR actuel + 5 kg.
  const stats = await (await page.request.get(`${APP}/api/exercises/${EXO}/stats`)).json();
  const record = String(Math.floor(stats.pr?.weightKg ?? 100) + 5);
  await page.getByLabel('Poids (kg)').fill(record);
  await page.getByRole('button', { name: new RegExp(`^Valider ${record}`) }).click();
  await page.getByRole('heading', { name: 'Nouveau PR' }).waitFor();
  await shot('seance-pr-dore');

  await page.getByRole('button', { name: 'Baisser la charge, sans pause' }).click();
  await page.getByRole('dialog').waitFor();
  await page.getByRole('dialog').getByLabel('Répétitions').fill('4');
  await shot('seance-baisser');
  await page.getByRole('dialog').getByRole('button', { name: /^Valider/ }).click();
  await page.getByRole('button', { name: /répétitions en tout/ }).waitFor();
  await page.evaluate(() => window.scrollTo(0, 0));
  await shot('seance-degressif');

  await page.getByRole('button', { name: 'Terminer', exact: true }).click();
  await page.getByRole('button', { name: 'Terminer et enregistrer' }).click();
  await page.getByRole('heading', { name: 'Séance finie' }).waitFor();
  await page.waitForLoadState('networkidle');
  await shot('bilan', true);

  await page.goto(`${APP}/exercices/${EXO}`);
  await page.waitForLoadState('networkidle');
  await shot('fiche-pr-dore');
  await page.goto(`${APP}/historique`);
  await page.waitForLoadState('networkidle');
  await shot('historique');
  await page.goto(`${APP}/historique/${id}`);
  await page.waitForLoadState('networkidle');
  await shot('historique-detail-degressif', true);
  await ctx.close();
}
await browser.close();
console.log('captures faites');
