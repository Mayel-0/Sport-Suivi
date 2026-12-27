// Captures v6 (MAEL-482) des vrais écrans, v6.css injecté. App sur :5471, comptes de docs/integration/outils/seed.mjs.
// Usage : node captures.mjs <dossier> <largeurs,…> [v6.css ou -] [sombre,clair] [écrans,…]
// Largeur au format 1440 ou 844x390. Chaque écran est capturé en sombre et en clair.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright-core';

const APP = 'http://localhost:5471';
const MDP = process.env.CAPTURES_MDP;
const [OUT, LARG = '390', CSS, THEMES = 'sombre,clair', SEULS] = process.argv.slice(2);
const css = CSS && CSS !== '-' ? readFileSync(CSS, 'utf8') : '';
const seuls = SEULS ? SEULS.split(',') : null;
mkdirSync(OUT, { recursive: true });
const HAUTEURS = { '360x640': 640,  390: 844, 360: 780, 768: 1024, 820: 1180, 1024: 768, 1180: 820, 1440: 900 };
const tailles = LARG.split(',').map((t) => {
  const [w, h] = t.split('x').map(Number);
  return { w, h: h || HAUTEURS[w] || 900, tag: t };
});
const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' });
const dom = {};

async function contexte(theme, taille, email) {
  const ctx = await browser.newContext({
    locale: 'fr-FR', timezoneId: 'Europe/Paris', extraHTTPHeaders: { Origin: APP },
    viewport: { width: taille.w, height: taille.h }, colorScheme: theme === 'sombre' ? 'dark' : 'light',
    serviceWorkers: 'block',
  });
  if (email) await ctx.request.post(`${APP}/api/auth/login`, { data: { email, password: MDP } });
  if (css) await ctx.addInitScript((c) => {
    const ajout = () => { const s = document.createElement('style'); s.id = 'v6'; s.textContent = c; document.head.append(s); };
    if (document.head) ajout(); else document.addEventListener('DOMContentLoaded', ajout);
  }, css);
  return ctx;
}

async function attendre(page) {
  await page.locator('h1').first().waitFor({ timeout: 15000 });
  await page.waitForLoadState('networkidle');
  await page.locator('#lancement').waitFor({ state: 'detached', timeout: 8000 }).catch(() => {});
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(700);
}

for (const theme of THEMES.split(',')) {
  for (const taille of tailles) {
    const shot = async (page, nom, plein = true) => {
      if (seuls && !seuls.includes(nom)) return;
      await page.mouse.move(taille.w - 2, 2);
      await page.waitForTimeout(150);
      // Paysage : ce que montre l'écran (le panneau collant se découpe mal en capture pleine page).
      await page.screenshot({ path: `${OUT}/${nom}-${taille.tag}-${theme}.png`, fullPage: plein && taille.h > 500 });
      if (theme === 'sombre') dom[nom] = await page.evaluate(() => document.querySelector('#root').outerHTML);
    };
    const visite = async (page, nom, chemin) => {
      if (seuls && !seuls.includes(nom)) return;
      await page.goto(APP + chemin);
      await attendre(page);
      // C3 (handoff v6) : les faisceaux rejoignent la note sous les repères, comme dans fiche.html.
      if (nom === 'fiche') await page.evaluate(() => {
        const f = document.querySelector('.fiche__faisceaux'); const n = document.querySelector('.fiche__note');
        if (f && n) { n.textContent = `${n.textContent ? `${n.textContent} · ` : ''}${f.textContent}`; f.remove(); }
      });
      await shot(page, nom, nom !== 'exercices');
    };

    // Déconnecté
    const anon = await contexte(theme, taille);
    const pa = await anon.newPage();
    await pa.goto(APP + '/login');
    await attendre(pa);
    await shot(pa, 'connexion');
    await anon.close();

    const ctx = await contexte(theme, taille, 'mael@test.local');
    const p = await ctx.newPage();
    await visite(p, 'accueil', '/');
    await visite(p, 'mes-seances', '/mes-seances');
    await visite(p, 'exercices', '/exercices');
    await visite(p, 'fiche', '/exercices/399');
    await visite(p, 'historique', '/historique');
    await visite(p, 'profil', '/profil');
    await visite(p, 'poids', '/profil/poids');
    const { items } = await (await ctx.request.get(`${APP}/api/workouts`)).json();
    await visite(p, 'historique-detail', `/historique/${items[0].id}`);

    // Départ, puis séance
    await visite(p, 'groupe', '/depart/groupe');
    if (!(await p.url()).includes('/depart/groupe')) await p.goto(APP + '/depart/groupe');
    await p.locator('.carte-groupe').first().click();
    await attendre(p);
    await shot(p, 'nombre');
    await p.locator('.carte-nombre').nth(1).click();
    await attendre(p);
    await shot(p, 'programme');
    await p.locator('.bas .btn--action').click();
    await attendre(p);
    await shot(p, 'machine');
    await p.locator('.bas-phase .btn--action').click();
    await p.waitForTimeout(700);
    await shot(p, 'serie');
    await p.locator('.saisie-form .valider').click();
    await p.waitForTimeout(900);
    await shot(p, 'repos');
    await p.locator('.entete__machines').click();
    await p.waitForTimeout(600);
    await shot(p, 'feuille-machines', false);
    await p.keyboard.press('Escape');
    await p.waitForTimeout(300);
    await p.locator('.entete__fin').click().catch(() => {});
    await p.waitForTimeout(600);
    await shot(p, 'feuille-terminer', false);
    const id = p.url().match(/seance\/([^/?#]+)/)?.[1];
    await p.getByRole('button', { name: 'Terminer et enregistrer' }).click();
    await p.waitForURL(/bilan/);
    await attendre(p);
    await shot(p, 'bilan');
    // Séance de test retirée : l'historique reste celui de seed.mjs.
    if (id) await ctx.request.delete(`${APP}/api/workouts/${id}`);
    await ctx.close();
  }
}
writeFileSync(`${OUT}/dom.json`, JSON.stringify(dom));
await browser.close();
console.log('captures :', OUT);
