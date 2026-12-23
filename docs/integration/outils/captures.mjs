// Captures de l'intégration (MAEL-471) : app à 390 × 844 et 360 × 780, sombre et clair.
// Usage : node captures.mjs <dossier de sortie brute>
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { verifierTextes } from './debordements.mjs';

const APP = 'http://localhost:5471';
const OUT = process.argv[2];
const EMAIL = process.env.CAPTURES_EMAIL;
const PASSWORD = process.env.CAPTURES_MDP;
mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});

const pret = async (page) => {
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(400); // trame redessinée
};

async function variante(w, h, theme) {
  const tag = `${w}-${theme}`;
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, colorScheme: theme === 'sombre' ? 'dark' : 'light', locale: 'fr-FR' });
  const page = await ctx.newPage();
  const shot = async (nom) => {
    await pret(page);
    await verifierTextes(page, `${nom}-${tag}`); // aucun texte au-dessus de 0 ni hors de l'écran
    await page.screenshot({ path: `${OUT}/${nom}-${tag}.png` });
  };

  await page.goto(`${APP}/login`);
  await page.getByLabel('Email').waitFor();
  await shot('connexion');
  if (tag === '390-clair' || tag === '360-sombre') {
    await page.getByLabel('Email').fill(EMAIL);
    await page.getByLabel('Mot de passe').fill('pas-le-bon');
    await page.getByRole('button', { name: 'Se connecter' }).click();
    await page.getByRole('alert').waitFor();
    await shot('connexion-erreur');
  }
  await page.getByLabel('Email').fill(EMAIL);
  await page.getByLabel('Mot de passe').fill(PASSWORD);
  await page.getByRole('button', { name: 'Se connecter' }).click();
  await page.getByRole('link', { name: 'Accueil' }).waitFor();
  await page.evaluate((t) => fetch('/api/me', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ theme: t }) }), theme === 'sombre' ? 'dark' : 'light');
  await page.goto(`${APP}/`);
  await page.getByRole('heading', { level: 1, name: 'Dos / biceps' }).waitFor();
  await page.getByText('Dernière séance').waitFor();
  await shot('accueil');

  // Séance : commencer la proposition, valider, corriger, ajouter, PR, échauffement, hors ligne, envoi arrêté.
  await page.getByRole('button', { name: 'Commencer', exact: true }).click();
  await page.getByRole('button', { name: 'Terminer' }).waitFor();
  await page.getByRole('button', { name: /^Valider \d/ }).waitFor();
  await shot('seance');
  await page.getByRole('button', { name: /^Valider \d/ }).click();
  await page.getByRole('button', { name: /^Corriger la série 1/ }).waitFor();
  await page.getByRole('button', { name: /^Corriger la série 1/ }).click();
  await page.getByRole('dialog').waitFor();
  await shot('seance-corriger');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Ajouter un exercice à la séance' }).click();
  await page.getByRole('dialog').getByRole('button', { name: /^Ajouter / }).first().waitFor();
  await shot('seance-ajouter');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Plus 2,5 kg' }).click();
  await page.getByRole('button', { name: /^Valider \d/ }).click();
  await page.getByRole('heading', { name: 'Nouveau PR' }).waitFor();
  await page.waitForTimeout(500); // animation
  await shot('seance-pr');
  await page.getByRole('button', { name: 'Échauffement', pressed: false }).click();
  await shot('seance-echauffement');
  await page.getByRole('button', { name: 'Échauffement', pressed: true }).click();
  await ctx.setOffline(true);
  await page.getByRole('button', { name: /^Valider \d/ }).click();
  await page.getByText(/^Hors connexion\./).waitFor();
  await shot('seance-hors-ligne');
  await page.route('**/api/workout-exercises/*/sets', (r) => r.fulfill({ status: 409, contentType: 'application/json', body: '{"error":"Série déjà enregistrée"}' }));
  await ctx.setOffline(false);
  await page.getByText('Envoi arrêté.').waitFor({ timeout: 20000 });
  await shot('seance-envoi-arrete');
  await page.unroute('**/api/workout-exercises/*/sets');
  await page.getByRole('button', { name: 'Réessayer' }).click();
  await page.getByText('Envoi arrêté.').waitFor({ state: 'detached' });

  await page.getByRole('link', { name: 'Mettre la séance en pause' }).click();
  await page.getByText(/^En pause/).waitFor();
  await shot('accueil-reprendre');
  // Séance d'essai supprimée : les captures suivantes repartent des mêmes données.
  await page.getByRole('link', { name: 'Reprendre la séance' }).click();
  await page.getByRole('button', { name: 'Terminer' }).click();
  await page.getByRole('button', { name: 'Supprimer la séance' }).click();
  await page.getByRole('button', { name: 'Supprimer la séance' }).click();
  await page.getByRole('button', { name: 'Commencer', exact: true }).waitFor();

  await page.goto(`${APP}/exercices`);
  await page.getByRole('heading', { name: 'Déjà faits' }).waitFor();
  await shot('catalogue');
  await page.goto(`${APP}/exercices?q=presse%20salle%20bordeaux`);
  await page.getByText('Rien pour').waitFor();
  await shot('catalogue-vide');

  await page.goto(`${APP}/exercices/399`);
  await page.locator('.corps3d[data-mode="3d"]').waitFor({ timeout: 30000 });
  await page.waitForTimeout(800);
  await shot('fiche');
  await page.route('**/assets/corps-*.glb', (r) => r.abort());
  await page.route('**/corps3d*.js*', (r) => r.abort());
  await page.goto(`${APP}/exercices/399`);
  await page.getByText('Touche un muscle').waitFor();
  await shot('fiche-secours-2d');
  await page.unrouteAll();

  await page.goto(`${APP}/historique`);
  await page.getByRole('list', { name: 'Séances passées' }).waitFor();
  await page.locator('.grille .s').first().waitFor();
  await shot('historique');

  await page.goto(`${APP}/profil`);
  await page.getByRole('region', { name: 'Modèle 3D' }).waitFor();
  await shot('profil');
  await page.getByRole('button', { name: 'Supprimer mon compte et mes données' }).click();
  await page.getByRole('dialog').waitFor();
  await shot('profil-supprimer');
  await page.getByLabel('Ton mot de passe').fill('pas-le-bon');
  await page.getByRole('button', { name: 'Supprimer mon compte', exact: true }).click();
  await page.getByText('Mot de passe incorrect.').waitFor();
  await shot('profil-supprimer-erreur');
  await ctx.close();
}

for (const [w, h] of [[390, 844], [360, 780]]) for (const theme of ['sombre', 'clair']) await variante(w, h, theme);
await browser.close();
console.log('captures faites');
