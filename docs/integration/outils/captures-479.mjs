// Captures MAEL-479 (/bienvenue, « Toi », poids) : 390 × 844, thème sombre puis clair.
// Usage : CAPTURES_EMAIL=… CAPTURES_VIDE=… CAPTURES_MDP=… node captures-479.mjs <dossier>
// CAPTURES_EMAIL : compte avec réponses et pesées (ecrans.mjs les crée) · CAPTURES_VIDE : compte sans réponse.
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright-core';

const APP = 'http://localhost:5471';
const OUT = process.argv[2] ?? 'captures-479';
mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' });

for (const theme of ['sombre', 'clair']) {
  const ouvrir = async (email) => {
    const ctx = await browser.newContext({ locale: 'fr-FR', extraHTTPHeaders: { Origin: APP }, viewport: { width: 390, height: 844 }, colorScheme: theme === 'sombre' ? 'dark' : 'light' });
    await ctx.request.post(`${APP}/api/auth/login`, { data: { email, password: process.env.CAPTURES_MDP } });
    const page = await ctx.newPage();
    const shot = async (nom, aller) => {
      if (aller) {
        await page.goto(APP + aller);
        await page.locator('h1').first().waitFor();
        await page.waitForLoadState('networkidle');
      }
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(500);
      await page.screenshot({ path: `${OUT}/${nom}-390-${theme}.png`, fullPage: true });
    };
    return { ctx, page, shot };
  };

  const vide = await ouvrir(process.env.CAPTURES_VIDE);
  await vide.shot('bienvenue', '/bienvenue');
  await vide.page.getByRole('radio', { name: 'Prendre du muscle' }).click();
  await vide.page.getByRole('radio', { name: 'Normale' }).click();
  await vide.page.getByRole('radio', { name: 'Intermédiaire' }).click();
  await vide.page.getByLabel('Taille', { exact: true }).fill('178');
  await vide.shot('bienvenue-rempli');
  await vide.page.getByLabel('Poids', { exact: true }).fill('8');
  await vide.page.getByRole('button', { name: 'Continuer' }).click();
  await vide.shot('bienvenue-erreur');
  await vide.page.getByLabel('Poids', { exact: true }).fill('80,5');
  // Coupure réseau simulée sur l'écriture : la saisie reste, le message le dit.
  await vide.page.route('**/api/me', (r) => (r.request().method() === 'PATCH' ? r.abort('internetdisconnected') : r.continue()));
  await vide.page.getByRole('button', { name: 'Continuer' }).click();
  await vide.page.getByText('Pas de connexion réseau').waitFor();
  await vide.shot('bienvenue-hors-ligne');
  await vide.ctx.close();

  const plein = await ouvrir(process.env.CAPTURES_EMAIL);
  await plein.shot('profil', '/profil');
  await plein.shot('toi', '/profil/toi');
  await plein.shot('poids', '/profil/poids');
  await plein.page.getByRole('button', { name: /^Corriger la pesée/ }).first().click();
  await plein.shot('poids-corriger');
  await plein.ctx.close();
}
await browser.close();
