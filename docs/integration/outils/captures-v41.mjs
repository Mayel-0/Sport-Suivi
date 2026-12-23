// Captures des écrans v4.1 (MAEL-473) : lancement, inscription et ses états, connexion, accueil sans séance, squelettes, serveur injoignable.
// Mêmes noms que les captures de Léa (docs/design/captures/v4) pour que compose.mjs les mette côte à côte.
// Usage : node captures-v41.mjs <dossier de sortie brute>  (comptes CAPTURES_EMAIL et CAPTURES_VIDE)
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { verifierTextes } from './debordements.mjs';

const APP = 'http://localhost:5471';
const OUT = process.argv[2];
const MDP = process.env.CAPTURES_MDP;
mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' });
const json = (status, error) => ({ status, contentType: 'application/json', body: JSON.stringify({ error }) });
// Réponses du serveur pour chaque état de la maquette inscription.html (?etat=…).
const REFUS = {
  'email-pris': json(409, 'Un compte existe déjà avec cet email. Connecte-toi.'),
  tentatives: json(429, 'Trop de tentatives, réessaie dans 15 minutes'),
  complet: json(403, 'Les inscriptions sont complètes pour le moment.'),
};

async function variante(w, h, theme) {
  const tag = `${w}-${theme}`;
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, colorScheme: theme === 'sombre' ? 'dark' : 'light', locale: 'fr-FR' });
  const page = await ctx.newPage();
  const shot = async (nom) => {
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(400); // trame redessinée
    await verifierTextes(page, `${nom}-${tag}`);
    await page.screenshot({ path: `${OUT}/${nom}-${tag}.png` });
  };
  const inscription = async (etat, email = 'lea@exemple.fr', mdp = 'barre-olympique') => {
    await page.goto(`${APP}/inscription`);
    await page.getByRole('heading', { level: 1, name: 'Créer un compte' }).waitFor();
    if (email) await page.getByLabel('Email').fill(email);
    if (mdp) await page.getByLabel('Mot de passe').fill(mdp);
    if (REFUS[etat] || etat === 'envoi') {
      await page.route('**/api/auth/register', (r) => (etat === 'envoi' ? undefined : r.fulfill(REFUS[etat])));
      await page.getByRole('button', { name: 'Créer mon compte' }).click();
      await (etat === 'envoi' ? page.getByRole('button', { name: 'Création du compte' }) : page.getByRole('alert')).waitFor();
    }
    await shot(etat ? `inscription-${etat}` : 'inscription');
    await page.unrouteAll({ behavior: 'ignoreErrors' });
  };

  // Lancement : /api/me retenu 2,5 s pour le voir (il n'apparaît qu'après 200 ms, en fondu de 160 ms).
  await page.route('**/api/me', async (r) => {
    await new Promise((fin) => setTimeout(fin, 2500));
    await r.continue().catch(() => {});
  });
  await page.goto(`${APP}/login`);
  await page.waitForTimeout(700);
  await page.screenshot({ path: `${OUT}/lancement-${tag}.png` });
  await page.unrouteAll({ behavior: 'ignoreErrors' });
  await page.locator('#lancement').waitFor({ state: 'detached' });

  // Serveur injoignable au démarrage : page « Réessayer » de RequireAuth.
  await page.route('**/api/me', (r) => r.abort('connectionrefused'));
  await page.goto(`${APP}/`);
  await page.getByRole('button', { name: 'Réessayer' }).waitFor({ timeout: 8000 });
  await shot('serveur-injoignable');
  await page.unrouteAll({ behavior: 'ignoreErrors' });

  await page.goto(`${APP}/login`);
  await page.getByLabel('Email').waitFor();
  await shot('connexion');
  await inscription('');
  await inscription('vide', '', '');
  await inscription('court', 'lea@exemple.fr', 'barre-ol');
  for (const etat of Object.keys(REFUS)) await inscription(etat);
  await inscription('envoi');
  await page.goto(`${APP}/inscription`);
  await page.getByLabel('Email').fill('lea@exemple.fr');
  await page.getByLabel('Mot de passe').fill('barre-olympique');
  await ctx.setOffline(true);
  await page.getByText('Hors connexion.', { exact: false }).waitFor();
  await shot('inscription-hors-ligne');
  await ctx.setOffline(false);

  // Accueil d'un compte sans aucune séance.
  const headers = { Origin: APP };
  await ctx.request.post(`${APP}/api/auth/login`, { headers, data: { email: process.env.CAPTURES_VIDE, password: MDP } });
  await ctx.request.patch(`${APP}/api/me`, { headers, data: { theme: theme === 'sombre' ? 'dark' : 'light' } });
  await page.goto(`${APP}/`);
  await page.getByRole('region', { name: 'Groupe du jour' }).waitFor();
  await shot('accueil-choisir');

  // Squelettes : l'API de l'écran ne répond pas. Mouvement réduit pour une barre figée (pas en pleine respiration).
  await ctx.request.post(`${APP}/api/auth/login`, { headers, data: { email: process.env.CAPTURES_EMAIL, password: MDP } });
  await ctx.request.patch(`${APP}/api/me`, { headers, data: { theme: theme === 'sombre' ? 'dark' : 'light' } });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const { items } = await (await ctx.request.get(`${APP}/api/workouts?limit=1`)).json();
  for (const [nom, chemin, motif] of [
    ['accueil-chargement', '/', /\/api\/workouts(\/suggestion|\?limit=5$)/],
    ['catalogue-chargement', '/exercices', /\/api\/exercises\?/],
    ['fiche-machine-chargement', '/exercices/386', /\/api\/exercises\/\d+(\/stats)?$/],
    ['historique-chargement', '/historique', /\/api\/workouts\?/],
    ['seance-detail-chargement', `/historique/${items[0].id}`, /\/api\/workouts\/[0-9a-f-]{36}$/],
  ]) {
    await page.route(motif, () => {}); // jamais de réponse
    await page.goto(APP + chemin);
    await page.locator('.sq:not(.sq--attente)').first().waitFor();
    await shot(nom);
    await page.unrouteAll({ behavior: 'ignoreErrors' });
  }
  await ctx.close();
}

for (const [w, h, theme] of [[390, 844, 'sombre'], [360, 780, 'clair'], [390, 844, 'clair'], [360, 780, 'sombre']]) await variante(w, h, theme);
await browser.close();
console.log('captures v4.1 faites');
