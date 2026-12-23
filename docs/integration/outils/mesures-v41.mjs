// Maquettes v4.1 (MAEL-473) : inscription, accueil sans séance, squelettes. Même méthode que mesures.mjs :
// position, hauteur, police et couleurs de chaque élément clé, app comparée à la maquette.
// Usage : node mesures-v41.mjs <fichier.md>  (maquettes servies sur :8471, comptes CAPTURES_EMAIL et CAPTURES_VIDE)
import { writeFileSync } from 'node:fs';
import { chromium } from 'playwright-core';

const APP = 'http://localhost:5471';
const MAQ = 'http://localhost:8471';
const DECALAGE = -31; // barre d'état : 47 px dans la maquette, 16 px (--haut) dans l'app
const TOLERANCE = 2;
const MDP = process.env.CAPTURES_MDP;

const ECRANS = [
  {
    nom: 'inscription', maq: 'inscription.html?etat=vide', app: '/inscription',
    el: [['.marque .zone-rouge__aplat', 'aplat'], ['.marque h1', 'titre'], ['#email', 'champ email'], ['.regle', 'règle'], ['.note', 'texte enregistré'], ['.bas .btn--action', 'bouton'], ['.bas__lien', 'lien connexion']],
  },
  ...['email-pris', 'complet', 'hors-ligne'].map((etat) => ({
    nom: `inscription-${etat}`, maq: `inscription.html?etat=${etat}`, app: '/inscription', etat,
    el: [[etat === 'hors-ligne' ? '.info' : '.alerte', 'bandeau'], ['#email', 'champ email'], ['.bas .btn--action', 'bouton']],
  })),
  {
    nom: 'connexion', maq: 'connexion.html', app: '/login',
    el: [['.marque h1', 'titre'], ['.bas .btn--action', 'bouton'], ['.bas__lien', 'lien inscription']],
  },
  {
    nom: 'accueil-choisir', maq: 'accueil.html?etat=choisir', app: '/', compte: process.env.CAPTURES_VIDE,
    el: [['.scene .zone-rouge__aplat', 'aplat'], ['.scene h1', 'titre'], ['.scene__pourquoi', 'raison'], ['.scene__detail', 'détail'], ['.groupes h2', 'Groupe du jour'], ['.groupes .btn', '1er groupe'], ['.nav-bas', 'navigation']],
  },
];

const REFUS = { 'email-pris': [409, 'Un compte existe déjà avec cet email. Connecte-toi.'], complet: [403, 'Les inscriptions sont complètes pour le moment.'] };
/** Met l'écran d'inscription dans l'état de la maquette (réponse du serveur simulée, ou réseau coupé). */
async function mettreEtat(ctx, page, etat) {
  await page.getByLabel('Email').fill('lea@exemple.fr');
  await page.getByLabel('Mot de passe').fill('barre-olympique');
  if (etat === 'hors-ligne') {
    await ctx.setOffline(true);
    return page.locator('.info').waitFor();
  }
  const [status, error] = REFUS[etat];
  await page.route('**/api/auth/register', (r) => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify({ error }) }));
  await page.getByRole('button', { name: 'Créer mon compte' }).click();
  await page.getByRole('alert').waitFor();
}

const mesurer = (page, sel) =>
  page.evaluate((s) => {
    const el = document.querySelector(s);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    const st = getComputedStyle(el);
    return { top: Math.round(r.top), h: Math.round(r.height), font: `${st.fontWeight} ${st.fontSize} ${st.fontFamily.split(',')[0]}`, couleur: st.color, fond: st.backgroundColor };
  }, sel);

const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' });
const lignes = [];
let ecarts = 0;
for (const [w, h, theme] of [[390, 844, 'sombre'], [360, 780, 'clair']]) {
  for (const e of ECRANS) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, colorScheme: theme === 'sombre' ? 'dark' : 'light' });
    if (e.compte) {
      const headers = { Origin: APP };
      await ctx.request.post(`${APP}/api/auth/login`, { headers, data: { email: e.compte, password: MDP } });
      await ctx.request.patch(`${APP}/api/me`, { headers, data: { theme: 'system' } });
    }
    const app = await ctx.newPage();
    const maq = await ctx.newPage();
    // Maquette d'abord : l'état « hors ligne » coupe le réseau du contexte.
    await maq.goto(`${MAQ}/${e.maq}${e.maq.includes('?') ? '&' : '?'}theme=${theme}`);
    await maq.waitForTimeout(800);
    await app.goto(APP + e.app);
    await app.locator('h1').first().waitFor();
    if (e.etat) await mettreEtat(ctx, app, e.etat);
    await app.evaluate(() => document.fonts.ready);
    await app.waitForTimeout(800);
    for (const [sel, label] of e.el) {
      const m = await mesurer(maq, sel);
      const a = await mesurer(app, sel);
      if (!m || !a) {
        lignes.push(`| ${e.nom} | ${w} ${theme} | ${label} | ${m ? '' : 'absent maquette'} ${a ? '' : 'absent app'} | | | |`);
        ecarts++;
        continue;
      }
      const dTop = a.top - m.top - DECALAGE;
      const dBas = a.top + a.h - (m.top + m.h) - DECALAGE;
      const bas = Math.abs(a.top - m.top) <= TOLERANCE; // collé au bas de l'écran
      const okTop = bas || Math.abs(dTop) <= TOLERANCE || Math.abs(dBas) <= TOLERANCE;
      const okH = Math.abs(a.h - m.h) <= TOLERANCE || Math.abs(a.h - m.h - DECALAGE) <= TOLERANCE || (okTop && Math.abs(dBas) <= TOLERANCE);
      const okFont = a.font === m.font;
      const okCouleur = a.couleur === m.couleur && a.fond === m.fond;
      if (!(okTop && okH && okFont && okCouleur)) ecarts++;
      lignes.push(
        `| ${e.nom} | ${w} ${theme} | ${label} | ${bas ? 'ok (bas)' : okTop ? 'ok' : `${dTop > 0 ? '+' : ''}${dTop} px`} | ${okH ? 'ok' : `${m.h} → ${a.h} px`} | ${okFont ? 'ok' : `${m.font} → ${a.font}`} | ${okCouleur ? 'ok' : `${m.couleur}/${m.fond} → ${a.couleur}/${a.fond}`} |`,
      );
    }
    await ctx.close();
  }
}
await browser.close();
writeFileSync(process.argv[2], `| Écran | Taille | Élément | Position | Hauteur | Police | Couleurs |\n|---|---|---|---|---|---|---|\n${lignes.join('\n')}\n`);
console.log(`${lignes.length} mesures, ${ecarts} avec écart`);
