// Maquettes v6 (MAEL-482) : copie figée des vrais écrans de l'app (DOM et CSS du serveur de dev), plus v6.css.
// Usage : app sur http://localhost:5471 (compte de seed.mjs), puis
//   node maquettes.mjs <dossier v6>      → app.css, un .html par écran, exercices-duo.html, historique-duo.html
// Le corps 3D est remplacé par le corps 2D de secours (même mise en page) : les maquettes restent autonomes.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright-core';

const APP = 'http://localhost:5471';
const DIR = process.argv[2];
const EMAIL = process.env.CAPTURES_EMAIL ?? 'mael@test.local';
const MDP = process.env.CAPTURES_MDP;
if (!DIR || !MDP) throw new Error('Usage : CAPTURES_MDP=… node maquettes.mjs <dossier v6>');

const TRAMES = { tete: 'courte', entete: 'seance', marque: 'marque', scene: 'accueil', fiche: 'fiche' };
const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' });

async function contexte(connecte) {
  const ctx = await browser.newContext({ locale: 'fr-FR', timezoneId: 'Europe/Paris', extraHTTPHeaders: { Origin: APP }, viewport: { width: 1440, height: 900 }, colorScheme: 'dark', serviceWorkers: 'block' });
  await ctx.route('**/*.glb', (r) => r.abort());
  if (connecte) await ctx.request.post(`${APP}/api/auth/login`, { data: { email: EMAIL, password: MDP } });
  return ctx;
}
async function pret(page) {
  await page.locator('h1').first().waitFor({ timeout: 15000 });
  await page.waitForLoadState('networkidle');
  await page.locator('#lancement').waitFor({ state: 'detached', timeout: 8000 }).catch(() => {});
  await page.waitForTimeout(600);
}
/** DOM de .app : canvas de trame marqués par réglage, lancement retiré, rien d'interactif à rejouer. */
const figer = (page) => page.evaluate((trames) => {
  const app = document.querySelector('.app').cloneNode(true);
  app.querySelectorAll('canvas').forEach((c) => {
    const zone = [...c.parentElement.classList].find((k) => trames[k]);
    const neuf = document.createElement('canvas');
    if (c.classList.contains('trame')) { neuf.className = 'trame'; neuf.dataset.trame = trames[zone] ?? 'courte'; neuf.setAttribute('aria-hidden', 'true'); }
    c.replaceWith(neuf);
  });
  app.querySelectorAll('[data-discover]').forEach((a) => a.removeAttribute('data-discover'));
  app.querySelectorAll('.vue-avant, .vue-arriere, .vue-onglet').forEach((e) => e.classList.remove('vue-avant', 'vue-arriere', 'vue-onglet'));
  return app.outerHTML;
}, TRAMES);

const page = (titre, corps) => `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>Sport-Suivi v6 · ${titre}</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@500;600;700&family=Barlow:wght@400;500;600&display=swap">
<link rel="stylesheet" href="app.css">
<link rel="stylesheet" href="v6.css">
<script src="maquette.js"></script>
</head>
<body>
<div id="root">${corps}</div>
</body>
</html>
`;
const ecrire = (nom, titre, corps) => writeFileSync(join(DIR, `${nom}.html`), page(titre, corps));

// ── Déconnecté : connexion, et la feuille de style de l'app ──
const anon = await contexte(false);
const pa = await anon.newPage();
await pa.goto(APP + '/login');
await pret(pa);
// Texte source des feuilles (cssText perd les raccourcis « font » écrits avec var()) ; polices : Google Fonts.
const appCss = await pa.evaluate(() => [...document.querySelectorAll('style[data-vite-dev-id]')]
  .map((s) => s.textContent.replace(/@font-face\s*{[^}]*}/g, '').replace(/\/\*# sourceMappingURL=[^*]*\*\//g, ''))
  .join('\n'));
writeFileSync(join(DIR, 'app.css'), `/* Copie de la feuille de l'app (front/src/styles, commit du correctif « parcours par étapes »), pour les maquettes seulement. */\n${appCss}\n`);
ecrire('connexion', 'Connexion', await figer(pa));
await anon.close();

// ── Connecté ──
const ctx = await contexte(true);
const p = await ctx.newPage();
const visite = async (nom, titre, chemin) => { await p.goto(APP + chemin); await pret(p); const dom = await figer(p); ecrire(nom, titre, dom); return dom; };
await visite('accueil', 'Accueil', '/');
await visite('mes-seances', 'Mes séances', '/mes-seances');
const liste = await visite('exercices', 'Exercices', '/exercices');
// C3 (défaut à 360 px) : les faisceaux quittent la colonne étroite à côté du corps et rejoignent la note sous les repères.
const corrigerFiche = (dom) => {
  const m = dom.match(/<p class="fiche__faisceaux">([\s\S]*?)<\/p>/);
  if (!m) return dom;
  return dom.replace(m[0], '').replace(/<p class="fiche__note">([\s\S]*?)<\/p>/, (_, t) => `<p class="fiche__note">${t ? `${t} · ` : ''}${m[1]}</p>`);
};
await p.goto(APP + '/exercices/399'); await pret(p);
const fiche = corrigerFiche(await figer(p));
ecrire('fiche', 'Fiche machine', fiche);
const historique = await visite('historique', 'Historique', '/historique');
await visite('profil', 'Profil', '/profil');
await visite('poids', 'Poids', '/profil/poids');
const { items } = await (await ctx.request.get(`${APP}/api/workouts`)).json();
const detail = await visite('historique-detail', 'Détail d’une séance', `/historique/${items[0].id}`);

await visite('groupe', 'Choix du groupe', '/depart/groupe');
await p.locator('.carte-groupe').first().click(); await pret(p); ecrire('nombre', 'Nombre de machines', await figer(p));
await p.locator('.carte-nombre').nth(1).click(); await pret(p); ecrire('programme', 'Programme', await figer(p));
await p.locator('.bas .btn--action').click(); await pret(p); ecrire('machine', 'Séance : la machine', await figer(p));
await p.locator('.bas-phase .btn--action').click(); await p.waitForTimeout(700); ecrire('serie', 'Séance : la série', await figer(p));
await p.locator('.saisie-form .valider').click(); await p.waitForTimeout(900); ecrire('repos', 'Séance : le repos', await figer(p));
await p.locator('.entete__machines').click(); await p.waitForTimeout(500); ecrire('feuille-machines', 'Fenêtre : tes machines', await figer(p));
await p.keyboard.press('Escape'); await p.waitForTimeout(400);
await p.locator('.entete__fin').click(); await p.waitForTimeout(500); ecrire('feuille-terminer', 'Fenêtre : terminer', await figer(p));
const id = p.url().match(/seance\/([^/?#]+)/)?.[1];
await p.getByRole('button', { name: 'Terminer et enregistrer' }).click();
await p.waitForURL(/bilan/); await pret(p); ecrire('bilan', 'Bilan', await figer(p));
if (id) await ctx.request.delete(`${APP}/api/workouts/${id}`);
await ctx.close();
await browser.close();

// ── Duo (1280 px et plus) : liste et détail dans le même écran ──
const sansNav = (dom) => dom.replace(/<div class="bas"><nav class="nav-bas"[\s\S]*?<\/nav><\/div>/, '');
const interieur = (dom) => dom.replace(/^<div class="app">/, '').replace(/<\/div>$/, '');
const choisir = (dom, href) => dom.replace(`href="${href}"`, `href="${href}" aria-current="page"`);
const duo = (gauche, droite) => `<div class="app"><div class="duo"><div class="duo__liste">${interieur(gauche)}</div><div class="duo__detail">${interieur(droite)}</div></div></div>`;
ecrire('exercices-duo', 'Exercices et fiche côte à côte', duo(choisir(sansNav(liste), '/exercices/399'), fiche));
ecrire('historique-duo', 'Historique et détail côte à côte', duo(choisir(sansNav(historique), `/historique/${items[0].id}`), detail));
console.log('maquettes écrites dans', DIR, '· app.css', Math.round(readFileSync(join(DIR, 'app.css')).length / 1024), 'Kio');
