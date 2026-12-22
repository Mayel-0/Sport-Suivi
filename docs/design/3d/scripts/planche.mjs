// Planche des 15 muscles à 390 px (clair et sombre) + contrôles du module.
// Chaque muscle est montré en principal, avec des secondaires d'exercice réalistes ;
// chaque code apparaît aussi au moins une fois en secondaire.
// Usage : python3 -m http.server 8765 (depuis docs/design/3d), puis node scripts/planche.mjs
import { chromium } from 'playwright-core';
import { mkdirSync, writeFileSync } from 'node:fs';

const BASE = process.env.DEMO_URL ?? 'http://localhost:8765';
const LARGEUR_CARTE = 122;
const HAUTEUR_CORPS = 236;
const PLANCHE = [
  ['chest', 'Pecs', ['shoulders', 'triceps']],
  ['shoulders', 'Épaules', ['triceps', 'traps', 'abs']],
  ['biceps', 'Biceps', ['forearms']],
  ['triceps', 'Triceps', ['chest', 'shoulders']],
  ['forearms', 'Avant-bras', ['biceps']],
  ['traps', 'Trapèzes', ['shoulders', 'lats']],
  ['lats', 'Grand dorsal', ['biceps', 'traps']],
  ['lower_back', 'Lombaires', ['glutes', 'hamstrings']],
  ['abs', 'Abdos', ['lower_back']],
  ['glutes', 'Fessiers', ['hamstrings', 'abductors']],
  ['quads', 'Quadriceps', ['glutes', 'adductors']],
  ['hamstrings', 'Ischios', ['glutes', 'calves']],
  ['adductors', 'Adducteurs', ['quads']],
  ['abductors', 'Abducteurs', ['glutes']],
  ['calves', 'Mollets', ['hamstrings']],
];

const secondairesVus = new Set(PLANCHE.flatMap(([, , s]) => s));
const manquants = PLANCHE.map(([c]) => c).filter((c) => !secondairesVus.has(c));
if (manquants.length) throw new Error(`Jamais en secondaire : ${manquants.join(', ')}`);

mkdirSync('captures/muscles', { recursive: true });
const navigateur = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal'] });
try {
  const page = await navigateur.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  page.on('pageerror', (e) => { throw e; });

  for (const theme of ['clair', 'sombre']) {
    for (const [code, , sec] of PLANCHE) {
      await page.goto(`${BASE}/demo/essai-corps.html?code=${code}&sec=${sec.join(',')}&theme=${theme}&w=${LARGEUR_CARTE}&h=${HAUTEUR_CORPS}`);
      await page.waitForSelector('body[data-pret="oui"]', { timeout: 30000 });
      await page.waitForTimeout(150);
      await page.locator('#corps').screenshot({ path: `captures/muscles/${code}-${theme}.png`, omitBackground: true });
    }
    const cartes = PLANCHE.map(([code, nom, sec]) => `
      <figure><img src="muscles/${code}-${theme}.png" alt=""><figcaption><b>${nom}</b><span>${code}</span><span>+ ${sec.join(', ')}</span></figcaption></figure>`).join('');
    writeFileSync(`captures/planche-${theme}.html`, `<!doctype html><html lang="fr" data-theme="${theme}"><meta charset="utf-8">
<style>
  [data-theme="clair"] { --fond: #f3f2f0; --encre: #1a1614; --encre-2: #574f49; }
  [data-theme="sombre"] { --fond: #120f0e; --encre: #f6f2ee; --encre-2: #cfc6bf; }
  body { margin: 0; width: 390px; background: var(--fond); color: var(--encre); font: 12px/1.25 "Barlow", Arial, sans-serif; }
  h1 { font: 700 20px/1.1 "Barlow Condensed", "Arial Narrow", sans-serif; margin: 0; padding: 14px 12px 2px; text-transform: uppercase; }
  p { margin: 0; padding: 0 12px 8px; color: var(--encre-2); }
  main { display: grid; grid-template-columns: repeat(3, ${LARGEUR_CARTE}px); gap: 8px 6px; padding: 0 6px 12px; }
  figure { margin: 0; } img { display: block; width: ${LARGEUR_CARTE}px; height: ${HAUTEUR_CORPS}px; }
  figcaption { display: grid; padding: 2px 4px; } figcaption b { font-size: 14px; } figcaption span { color: var(--encre-2); }
</style>
<h1>15 muscles — thème ${theme}</h1><p>Rouge vif : principal. Rouge foncé : secondaires. Orientation de départ du module.</p>
<main>${cartes}</main></html>`);
    await page.goto(`${BASE}/captures/planche-${theme}.html`);
    await page.waitForLoadState('networkidle');
    await page.screenshot({ path: `captures/planche-${theme}.png`, fullPage: true });
  }

  // Contrôles : toucher d'un muscle, puis destruction complète.
  await page.goto(`${BASE}/demo/essai-corps.html?code=chest&theme=clair&w=390&h=600&angle=0`);
  await page.waitForSelector('body[data-pret="oui"]');
  const boite = await page.locator('#corps').boundingBox();
  await page.mouse.click(boite.x + boite.width * 0.44, boite.y + boite.height * 0.25);
  const touche = await page.evaluate(() => document.body.dataset.touche);
  const apres = await page.evaluate(() => {
    window.corps.detruire();
    return { canevas: document.querySelectorAll('#corps canvas').length };
  });
  console.log(`toucher sur le pec gauche → ${touche} ; après detruire() : ${apres.canevas} canevas`);
} finally {
  await navigateur.close();
}
