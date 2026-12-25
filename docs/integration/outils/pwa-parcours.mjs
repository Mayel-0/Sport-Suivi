// Parcours hors ligne et mises à jour sur le build de production (MAEL-480), dans Chrome.
// Prérequis : back sur une base de test (port 3471, catalogue importé), pwa-serveur.mjs sur 5471, et trois
// builds : A = version d'avant (autoUpdate), B = cette version, B2 = B reconstruite (APP_COMMIT=b2-test).
// Usage : node pwa-parcours.mjs <dist-A> <dist-B> <dist-B2> <dossier de captures>
// Sort en erreur au premier contrôle raté. Compte de test créé à chaque passage (mot de passe aléatoire).
import { randomUUID } from 'node:crypto';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright-core';

const APP = 'http://localhost:5471';
const API = 'http://localhost:3471/api';
const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const [DIST_A, DIST_B, DIST_B2, CAPTURES] = process.argv.slice(2);
if (!DIST_B2 || !CAPTURES) throw new Error('usage : node pwa-parcours.mjs <dist-A> <dist-B> <dist-B2> <captures>');
mkdirSync(CAPTURES, { recursive: true });

const resultats = [];
function ok(condition, message) {
  if (!condition) throw new Error(`ÉCHEC : ${message}`);
  resultats.push(message);
  console.log(`✓ ${message}`);
}
const servir = (dossier) => fetch(`${APP}/__version`, { method: 'POST', body: JSON.stringify({ dossier: resolve(dossier) }) });

// ─── Compte et séances de départ, par l'API ──────────────────────────────────
async function compte() {
  const email = `pwa-${randomUUID().slice(0, 8)}@test.local`;
  const password = randomUUID();
  let cookie = '';
  const call = async (method, path, body) => {
    const res = await fetch(API + path, { method, headers: { 'Content-Type': 'application/json', Origin: APP, cookie }, body: body && JSON.stringify(body) });
    const set = res.headers.get('set-cookie');
    if (set) cookie = set.split(';')[0];
    if (!res.ok) throw new Error(`${method} ${path} ${res.status} ${await res.text()}`);
    return res.json();
  };
  await call('POST', '/auth/register', { email, password });
  // Deux séances il y a 3 et 6 jours, sur les machines de la proposition Pecs / triceps.
  const push = await call('GET', '/workouts/suggestion?group=push');
  for (const [jours, kg] of [[6, 40], [3, 45]]) {
    const id = randomUUID();
    const debut = new Date(Date.now() - jours * 86_400_000);
    await call('POST', '/workouts', { id, startedAt: debut.toISOString() });
    for (const exo of push.exercises.slice(0, 3)) {
      const weId = randomUUID();
      await call('POST', `/workouts/${id}/exercises`, { id: weId, exerciseId: exo.id });
      for (let i = 0; i < 3; i++) await call('POST', `/workout-exercises/${weId}/sets`, { id: randomUUID(), weightKg: exo.kind === 'weighted' ? kg : null, reps: 10, isWarmup: false });
    }
    await call('PATCH', `/workouts/${id}`, { finishedAt: new Date(debut.getTime() + 3_000_000).toISOString() });
  }
  await call('POST', '/me/weights', { weightKg: 72.5, measuredOn: new Date().toISOString().slice(0, 10) });
  return { email, password, call, push };
}

// ─── Navigateur : profil persistant (tuer puis rouvrir = fermer puis relancer Chrome) ─────
async function ouvrir(dossierProfil, { horsLigne = false, theme = 'dark' } = {}) {
  const ctx = await chromium.launchPersistentContext(dossierProfil, {
    executablePath: CHROME,
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    locale: 'fr-FR',
    colorScheme: theme,
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  });
  if (horsLigne) await ctx.setOffline(true);
  const page = ctx.pages()[0] ?? (await ctx.newPage());
  return { ctx, page };
}

async function connecter(page, { email, password }) {
  await page.goto(`${APP}/login`);
  await page.getByLabel('Email').fill(email);
  await page.locator('input[type=password]').fill(password);
  await page.locator('button[type=submit]').click();
  await page.waitForURL((u) => !u.pathname.startsWith('/login'));
}

/** Service worker actif et paquet hors ligne reçu (Profil > Application : « Prêt hors ligne »). */
async function attendrePret(page) {
  await page.waitForFunction(() => navigator.serviceWorker?.controller !== null, null, { timeout: 30_000 });
  await page.goto(`${APP}/profil`);
  await page.getByText('Prêt hors ligne').waitFor({ timeout: 60_000 });
}

const file = (page) =>
  page.evaluate(
    () =>
      new Promise((resolve) => {
        const req = indexedDB.open('sport-suivi');
        req.onsuccess = () => {
          const get = req.result.transaction('local').objectStore('local').get('state');
          get.onsuccess = () => resolve(get.result ?? null);
        };
      }),
  );

/** Attend que la file d'envoi soit vide (tout est parti), 60 s au plus. */
async function fileVide(page) {
  for (let i = 0; i < 60; i++) {
    if ((await file(page))?.outbox.length === 0) return;
    await page.waitForTimeout(1_000);
  }
  throw new Error('ÉCHEC : la file d’envoi ne se vide pas');
}

async function series(page, n) {
  for (let i = 0; i < n; i++) {
    // Machine jamais faite : le type de séries est demandé d'abord.
    const constant = page.getByRole('button', { name: 'Constant', exact: true });
    if (await constant.isVisible().catch(() => false)) {
      await constant.click();
      await page.waitForTimeout(300);
    }
    const valider = page.locator('button.valider');
    if (await valider.isDisabled()) {
      const champs = page.locator('form.saisie-form input');
      const n = await champs.count();
      for (let c = 0; c < n; c++) await champs.nth(c).fill(c === n - 1 ? '10' : '50');
      await page.waitForTimeout(200);
    }
    await valider.click();
    await page.waitForTimeout(600); // rebond de 500 ms sur Valider
  }
}

const temp = mkdtempSync(join(tmpdir(), 'pwa-'));
let page;
try {
  // ═══ 1. Hors ligne complet (version B) ═══════════════════════════════════
  await servir(DIST_B);
  const mael = await compte();
  const profil = join(temp, 'b');
  let ctx;
  ({ ctx, page } = await ouvrir(profil));
  const requetes = [];
  page.on('request', (r) => r.url().includes('/api/') && requetes.push(new URL(r.url()).pathname));
  await connecter(page, mael);
  await attendrePret(page);
  ok(true, 'en ligne : service worker actif et paquet reçu (« Prêt hors ligne »)');
  const parMachine = requetes.filter((p) => /^\/api\/exercises\/\d+/.test(p)).length;
  ok(requetes.filter((p) => p === '/api/offline').length === 1 && parMachine === 0, `préchargement en une requête groupée, aucune par machine (${requetes.length} requêtes API en tout : ${[...new Set(requetes)].join(', ')})`);

  // Tuer puis rouvrir sans réseau.
  await ctx.close();
  ({ ctx, page } = await ouvrir(profil, { horsLigne: true }));
  const t0 = Date.now();
  await page.goto(`${APP}/`);
  await page.locator('#accueil-titre').waitFor();
  ok(Date.now() - t0 < 4_000, `mode avion, app rouverte : accueil affiché en ${Date.now() - t0} ms`);
  ok(!(await page.locator('#accueil-titre').innerText()).includes('indisponible'), 'séance proposée affichée sans réseau');
  await page.screenshot({ path: join(CAPTURES, 'hors-ligne-accueil-sombre.png') });

  for (const groupe of ['Dos / biceps', 'Jambes', 'Épaules / abdos', 'Pecs / triceps']) {
    const liste = page.getByRole('group', { name: 'Autre groupe' });
    if (!(await liste.isVisible())) await page.getByRole('button', { name: /Changer/ }).click();
    const bouton = liste.getByRole('button', { name: groupe });
    if (await bouton.count()) {
      await bouton.click();
      await page.locator('#accueil-titre', { hasText: groupe }).waitFor({ timeout: 3_000 });
    }
    ok((await page.locator('#accueil-titre').innerText()).includes(groupe), `groupe « ${groupe} » proposé hors ligne`);
  }

  await page.goto(`${APP}/exercices`);
  await page.getByLabel('Chercher une machine').fill('presse');
  await page.locator('.liste-exos li, ol li').first().waitFor({ timeout: 3_000 }).catch(() => undefined);
  const nPresse = await page.locator('main a[href^="/exercices/"]').count();
  ok(nPresse > 0, `recherche « presse » dans tout le catalogue hors ligne (${nPresse} résultats)`);
  await page.getByLabel('Chercher une machine').fill('');
  await page.getByRole('group', { name: 'Groupe musculaire' }).getByRole('button').nth(1).click();
  await page.waitForTimeout(300);
  ok((await page.locator('main a[href^="/exercices/"]').count()) > 0, 'filtre par groupe musculaire hors ligne');

  const machine = mael.push.exercises[0];
  await page.goto(`${APP}/exercices/${machine.id}`);
  await page.getByText('Dernière fois').first().waitFor({ timeout: 3_000 });
  await page.locator('[data-mode="3d"]').waitFor({ timeout: 15_000 });
  ok(true, `fiche « ${machine.name} » hors ligne : dernière fois, PR et corps 3D`);
  const jamaisFaite = mael.push.exercises.at(-1);
  await page.goto(`${APP}/exercices/${jamaisFaite.id + 1}`);
  await page.locator('h1').waitFor();
  ok(!(await page.getByText('Pas de connexion réseau').count()), 'fiche jamais visitée ouverte hors ligne');

  await page.goto(`${APP}/historique`);
  await page.locator('ol[aria-label="Séances passées"] a').first().click();
  await page.waitForURL(/\/historique\/.+/);
  await page.locator('h1').waitFor();
  ok(!(await page.getByText('Pas de connexion réseau').count()), 'historique et détail d’une séance hors ligne');
  await page.goto(`${APP}/profil/poids`);
  await page.getByText('72,5').first().waitFor({ timeout: 3_000 });
  ok(true, 'pesées lisibles hors ligne');
  await page.goto(`${APP}/profil`);
  await page.getByText('Prêt hors ligne').waitFor();
  ok(true, 'profil hors ligne : « Prêt hors ligne »');

  // Séance entière hors ligne.
  await page.goto(`${APP}/`);
  await page.getByRole('button', { name: 'Commencer' }).click();
  await page.waitForURL(/\/seance\//);
  await series(page, 3);
  await page.locator('button.entete__fin').click();
  await page.getByRole('button', { name: 'Terminer et enregistrer' }).click();
  await page.waitForURL(/\/bilan/);
  ok(true, 'séance entière faite hors ligne (3 séries, bilan affiché)');
  const enAttente = (await file(page)).outbox.length;
  ok(enAttente >= 5, `envois gardés sur le téléphone (${enAttente})`);
  await page.goto(`${APP}/historique`);
  const premiere = page.locator('ol[aria-label="Séances passées"] li').first();
  ok((await premiere.innerText()).length > 0 && (await page.locator('ol[aria-label="Séances passées"] li').count()) === 3, 'la séance hors ligne est déjà dans l’historique local');
  const faite = (await file(page)).bilan.workout.exercises[0];
  await page.goto(`${APP}/exercices/${faite.exerciseId}`);
  await page.getByText('Dernière fois').first().waitFor();
  const jour = new Date().toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
  await page.locator('.perf__bloc--derniere h2', { hasText: jour }).waitFor({ timeout: 5_000 });
  ok(true, `fiche : « Dernière fois » = la séance hors ligne (${jour})`);

  // Retour du réseau : tout part, une fois.
  await ctx.setOffline(false);
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await fileVide(page);
  const serveur = await mael.call('GET', '/workouts?limit=10');
  ok(serveur.total === 3, `de retour en ligne : 3 séances sur le serveur, pas de doublon (${serveur.total})`);
  const detail = await mael.call('GET', `/workouts/${serveur.items[0].id}`);
  const nSeries = detail.exercises.reduce((n, e) => n + e.sets.length, 0);
  ok(nSeries === 3 && serveur.items[0].finishedAt, `séance envoyée terminée, 3 séries sans doublon (${nSeries})`);
  await ctx.close();

  // ═══ 2. Mise à jour B → B2 avec une séance en cours et des envois en attente ═══
  ({ ctx, page } = await ouvrir(profil));
  await page.goto(`${APP}/`);
  await page.getByRole('button', { name: 'Commencer', exact: true }).click();
  await page.waitForURL(/\/seance\//);
  const seance = page.url();
  await page.route('**/api/**', (r) => (r.request().method() === 'GET' ? r.continue() : r.abort('internetdisconnected')));
  await series(page, 2);
  const avant = await file(page);
  ok(avant.outbox.length > 0 && avant.active, `séance en cours avec ${avant.outbox.length} envois en attente`);
  await servir(DIST_B2);
  await page.evaluate(() => navigator.serviceWorker.getRegistration().then((r) => r.update()));
  await page.waitForTimeout(4_000);
  ok(!(await page.getByText('Nouvelle version disponible').count()), 'aucun bandeau de mise à jour pendant la saisie de la séance');
  await page.getByRole('link', { name: 'Mettre la séance en pause' }).click();
  await page.getByText('Nouvelle version disponible').waitFor({ timeout: 30_000 });
  ok(true, 'bandeau « Nouvelle version disponible » sur l’accueil, pas de rechargement tout seul');
  await Promise.all([page.waitForEvent('load', { timeout: 30_000 }), page.getByRole('button', { name: 'Mettre à jour' }).click()]);
  await page.goto(`${APP}/profil`);
  await page.getByText('b2-test').waitFor({ timeout: 15_000 });
  const apres = await file(page);
  ok(apres.active?.id === avant.active.id && apres.outbox.length === avant.outbox.length, 'après la mise à jour : séance en cours et file d’envoi intactes');
  await page.unroute('**/api/**');
  await page.goto(seance);
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await fileVide(page);
  const enCours = await mael.call('GET', '/workouts?active=true&limit=1');
  const detailEnCours = await mael.call('GET', `/workouts/${enCours.items[0].id}`);
  ok(detailEnCours.exercises.reduce((n, e) => n + e.sets.length, 0) === 2, 'envois partis après la mise à jour, sans doublon');

  // ═══ 3. « Mettre à jour l'app » sans réseau : refus, rien de cassé ═══
  await page.goto(`${APP}/profil`);
  await ctx.setOffline(true);
  await page.getByRole('button', { name: 'Mettre à jour l’app' }).click();
  await page.getByText('Pas de réseau : mise à jour impossible').waitFor();
  ok(true, 'purge refusée sans réseau, avec le message');
  await page.screenshot({ path: join(CAPTURES, 'profil-purge-hors-ligne-sombre.png'), fullPage: true });
  await ctx.close();
  ({ ctx, page } = await ouvrir(profil, { horsLigne: true }));
  await page.goto(`${APP}/profil`);
  await page.getByText('Prêt hors ligne').waitFor({ timeout: 10_000 });
  ok(true, 'après le refus, l’app rouverte hors ligne marche toujours');
  await ctx.close();

  // ═══ 4. « Mettre à jour l'app » en ligne : purge, réinstallation, toujours prête hors ligne ═══
  ({ ctx, page } = await ouvrir(profil));
  await page.goto(`${APP}/profil`);
  await page.getByText('Prêt hors ligne').waitFor({ timeout: 30_000 });
  const local = await file(page);
  await Promise.all([page.waitForEvent('load', { timeout: 60_000 }), page.getByRole('button', { name: 'Mettre à jour l’app' }).click()]);
  await page.waitForFunction(() => navigator.serviceWorker?.controller !== null, null, { timeout: 30_000 });
  await page.goto(`${APP}/profil`);
  await page.getByText('Prêt hors ligne').waitFor({ timeout: 60_000 });
  const localApres = await file(page);
  ok(localApres.active?.id === local.active?.id && localApres.owner === local.owner, 'purge en ligne : séance en cours et compte gardés, de nouveau prêt hors ligne');
  const cookies = await ctx.cookies();
  ok(cookies.some((c) => c.name === 'sid'), 'purge : la connexion est gardée');
  await ctx.close();
  ({ ctx, page } = await ouvrir(profil, { horsLigne: true }));
  await page.goto(`${APP}/exercices/${machine.id}`);
  await page.locator('[data-mode="3d"]').waitFor({ timeout: 15_000 });
  ok(true, 'après la purge, mode avion : fiche et corps 3D toujours là');
  await ctx.close();

  // ═══ 5. Passage depuis la version d'avant (autoUpdate) ═══
  await servir(DIST_A);
  const ancien = join(temp, 'a');
  const autre = await compte();
  ({ ctx, page } = await ouvrir(ancien));
  await connecter(page, autre);
  await page.waitForFunction(() => navigator.serviceWorker?.controller !== null, null, { timeout: 30_000 });
  await page.getByRole('button', { name: 'Commencer', exact: true }).click();
  await page.waitForURL(/\/seance\//);
  await series(page, 1);
  const seanceA = (await file(page)).active.id;
  await servir(DIST_B);
  await page.reload();
  await page.waitForTimeout(5_000);
  await ctx.close();
  ({ ctx, page } = await ouvrir(ancien));
  await page.goto(`${APP}/profil`);
  await page.getByRole('heading', { name: 'Application' }).waitFor({ timeout: 30_000 }).catch(async () => {
    // Le nouveau service worker peut n'activer qu'à la fermeture suivante (fenêtres de l'ancien).
    await ctx.close();
    ({ ctx, page } = await ouvrir(ancien));
    await page.goto(`${APP}/profil`);
    await page.getByRole('heading', { name: 'Application' }).waitFor({ timeout: 30_000 });
  });
  ok((await file(page)).active?.id === seanceA, 'depuis la version autoUpdate : nouvelle version active, séance en cours gardée');
  const caches = await page.evaluate(() => caches.keys());
  ok(!caches.includes('api-catalogue'), `ancien cache des réponses du catalogue effacé (${caches.join(', ')})`);
  await page.getByText('Prêt hors ligne').waitFor({ timeout: 60_000 });
  ok(true, 'depuis la version autoUpdate : « Prêt hors ligne »');
  await ctx.close();

  // ═══ 6. Captures 390 px, sombre et clair ═══
  for (const theme of ['dark', 'light']) {
    const nom = theme === 'dark' ? 'sombre' : 'clair';
    ({ ctx, page } = await ouvrir(profil, { theme }));
    // Ce profil a la version B2 : le serveur sert B, puis B2 (fermer l'app a installé B entre-temps).
    await servir(theme === 'dark' ? DIST_B : DIST_B2);
    await page.goto(`${APP}/`);
    await page.getByText('Nouvelle version disponible').waitFor({ timeout: 30_000 });
    await page.screenshot({ path: join(CAPTURES, `mise-a-jour-bandeau-${nom}.png`) });
    await ctx.setOffline(true);
    await page.goto(`${APP}/exercices/${machine.id}`);
    await page.locator('[data-mode="3d"]').waitFor({ timeout: 15_000 });
    await page.screenshot({ path: join(CAPTURES, `hors-ligne-fiche-${nom}.png`) });
    await ctx.setOffline(false);
    await page.goto(`${APP}/profil`);
    await page.getByText('Prêt hors ligne').waitFor({ timeout: 30_000 });
    await page.getByRole('heading', { name: 'Application' }).scrollIntoViewIfNeeded();
    await page.screenshot({ path: join(CAPTURES, `profil-application-${nom}.png`) });
    await ctx.close();
  }
  console.log(`\n${resultats.length} contrôles réussis.`);
} catch (err) {
  await page?.screenshot({ path: join(CAPTURES, 'echec.png') }).catch(() => undefined);
  console.error('Page :', page?.url(), '\n', (await page?.locator('body').innerText().catch(() => ''))?.slice(0, 800));
  throw err;
} finally {
  rmSync(temp, { recursive: true, force: true });
}
