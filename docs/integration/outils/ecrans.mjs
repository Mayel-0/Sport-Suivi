// Contrôle des débordements (MAEL-473) : chaque écran, aux largeurs et hauteurs des iPhone (barres du
// navigateur comprises), texte normal et agrandi, avec les titres les plus longs du catalogue.
// Usage : CAPTURES_EMAIL=… CAPTURES_VIDE=… CAPTURES_MDP=… node ecrans.mjs [dossier de captures]
// CAPTURES_EMAIL : compte de seed.mjs · CAPTURES_VIDE : compte sans aucune séance.
import { randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { debordements } from './debordements.mjs';

const APP = 'http://localhost:5471';
const OUT = process.argv[2];
const MDP = process.env.CAPTURES_MDP;
if (OUT) mkdirSync(OUT, { recursive: true });

const LARGEURS = [360, 375, 393, 430];
const HAUTEURS = [550, 660];
// Texte agrandi : 125 % de la taille de base (réglage du téléphone, rem) ; zoom Safari 125 % = 393 / 1,25.
const VARIANTES = [
  ...LARGEURS.flatMap((w) => HAUTEURS.flatMap((h) => [{ w, h, texte: 100 }, { w, h, texte: 125 }])),
  ...HAUTEURS.map((h) => ({ w: 314, h: Math.round(h / 1.25), texte: 100, nom: 'zoom-safari' })),
];
// Noms les plus longs : 58 caractères ; mot de 15 lettres ; 20 caractères (dernier sans police réduite).
const FICHES = [386, 293, 41];
const SEANCE_EXO = 386;

const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' });

async function compte(email) {
  const ctx = await browser.newContext({ locale: 'fr-FR', extraHTTPHeaders: { Origin: APP } });
  if (email) {
    const res = await ctx.request.post(`${APP}/api/auth/login`, { data: { email, password: MDP } });
    if (!res.ok()) throw new Error(`connexion ${email} : ${res.status()}`);
  }
  // Corps 3D inutile ici (aucun texte) : le secours 2D a la même mise en page, et charge plus vite.
  await ctx.route('**/assets/corps-*.glb', (r) => r.abort());
  return ctx;
}

let fautes = 0;
async function controler(ctx, chemin, nom, action) {
  const page = await ctx.newPage();
  for (const v of VARIANTES) {
    await page.setViewportSize({ width: v.w, height: v.h });
    await page.goto(APP + chemin);
    await page.locator('h1').first().waitFor();
    if (action) await action(page);
    if (v.texte !== 100) await page.addStyleTag({ content: `html { font-size: ${v.texte}% !important; }` });
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(300); // trame et requêtes
    const tag = `${nom}-${v.nom ? `${v.nom}-` : ""}${v.w}x${v.h}-${v.texte}`;
    const liste = await debordements(page);
    if (liste.length) {
      fautes += liste.length;
      console.log(`✗ ${tag}\n  ${liste.join('\n  ')}`);
      if (OUT) await page.screenshot({ path: `${OUT}/${tag}.png`, fullPage: true });
    }
  }
  await page.close();
  console.log(`· ${nom} : ${VARIANTES.length} tailles contrôlées`);
}

const anonyme = await compte(null);
await controler(anonyme, '/login', 'connexion');
await controler(anonyme, '/inscription', 'inscription');

const vide = await compte(process.env.CAPTURES_VIDE);
await controler(vide, '/', 'accueil-sans-seance');

const plein = await compte(process.env.CAPTURES_EMAIL);
await controler(plein, '/', 'accueil');
await controler(plein, '/exercices', 'catalogue');
for (const id of FICHES) await controler(plein, `/exercices/${id}`, `fiche-${id}`);
await controler(plein, '/historique', 'historique');
const { items } = await (await plein.request.get(`${APP}/api/workouts`)).json();
await controler(plein, `/historique/${items[0].id}`, 'historique-detail');
await controler(plein, '/profil', 'profil');
// Pages « introuvable » : bouton retour au-dessus du titre, dans l'en-tête court.
await controler(plein, '/historique/00000000-0000-4000-8000-000000000000', 'historique-introuvable');
await controler(plein, '/exercices/999999', 'fiche-introuvable');

// Séance au nom d'exercice le plus long, supprimée à la fin.
const seance = randomUUID();
await plein.request.post(`${APP}/api/workouts`, { data: { id: seance, startedAt: new Date().toISOString() } });
await plein.request.post(`${APP}/api/workouts/${seance}/exercises`, { data: { id: randomUUID(), exerciseId: SEANCE_EXO } });
try {
  await controler(plein, `/seance/${seance}`, 'seance');
  await controler(plein, '/historique', 'historique-en-cours'); // ligne « … en cours »
} finally {
  await plein.request.delete(`${APP}/api/workouts/${seance}`);
}

// ── MAEL-477 : onglets de départ, séance perso, Mes séances, refaire, fin de liste, ajout, garder ──
const plein2 = await compte(process.env.CAPTURES_EMAIL); // téléphone neuf : pas de séance reprise
const onglet = (nom) => async (page) => { await page.getByRole('tab', { name: nom }).click(); await page.waitForTimeout(200); };
await controler(plein2, '/', 'depart-proposee', onglet('Proposée'));
await controler(plein2, '/', 'depart-perso', onglet('Perso'));
await controler(vide, '/', 'depart-mes-vide', onglet('Mes séances'));
const LONG = 'Séance du jeudi soir avec les machines du fond de la salle !';
const deja = (await (await plein2.request.get(`${APP}/api/saved-workouts`)).json()).items.length;
if (!deja) for (const [name, exerciseIds, isFavorite] of [[LONG, [386, 293, 41], true], ['Dos lourd', [41], false]]) {
  await plein2.request.post(`${APP}/api/saved-workouts`, { data: { id: randomUUID(), name, exerciseIds, isFavorite } });
}
await controler(plein2, '/', 'depart-mes', onglet('Mes séances'));
await controler(plein2, '/', 'depart-refaire', async (page) => {
  await onglet('Mes séances')(page);
  await page.getByRole('button', { name: `Refaire ${LONG}` }).first().click();
  await page.getByRole('dialog').waitFor();
});
await controler(plein2, '/', 'depart-preparer', async (page) => {
  await onglet('Mes séances')(page);
  await page.getByRole('button', { name: 'Préparer une séance' }).click();
  await page.getByRole('dialog').waitFor();
  await page.waitForTimeout(400);
});
await controler(plein2, '/', 'depart-retour-proposee', onglet('Proposée'));

const perso = randomUUID();
await plein2.request.post(`${APP}/api/workouts`, { data: { id: perso, startedAt: new Date().toISOString() } });
try {
  await controler(plein2, `/seance/${perso}`, 'seance-perso-vide', (page) => page.waitForTimeout(400));
} finally {
  await plein2.request.delete(`${APP}/api/workouts/${perso}`);
}
const plein3 = await compte(process.env.CAPTURES_EMAIL);
const fin = randomUUID();
await plein3.request.post(`${APP}/api/workouts`, { data: { id: fin, startedAt: new Date().toISOString() } });
await plein3.request.post(`${APP}/api/workouts/${fin}/exercises`, { data: { id: randomUUID(), exerciseId: SEANCE_EXO } });
try {
  await controler(plein3, `/seance/${fin}`, 'seance-ajouter', async (page) => {
    await page.getByRole('button', { name: 'Ajouter une machine' }).click();
    await page.getByRole('dialog').waitFor();
    await page.waitForTimeout(400);
  });
  await controler(plein3, `/seance/${fin}`, 'seance-garder', async (page) => {
    await page.getByRole('button', { name: 'Terminer la séance' }).click();
    await page.getByRole('button', { name: 'Garder dans Mes séances' }).click();
  });
} finally {
  await plein3.request.delete(`${APP}/api/workouts/${fin}`);
}

// ── MAEL-478 : type de séries, drop set, charge proposée, doré, bilan ──
const plein4 = await compte(process.env.CAPTURES_EMAIL);
const guidee = randomUUID();
const guideeExo = randomUUID();
await plein4.request.post(`${APP}/api/workouts`, { data: { id: guidee, startedAt: new Date().toISOString() } });
await plein4.request.post(`${APP}/api/workouts/${guidee}/exercises`, { data: { id: guideeExo, exerciseId: SEANCE_EXO } });
try {
  await controler(plein4, `/seance/${guidee}`, 'seance-type', (page) => page.getByRole('group', { name: 'Tes séries' }).waitFor());
  await plein4.request.patch(`${APP}/api/workout-exercises/${guideeExo}`, { data: { setScheme: 'progressif' } });
  await plein4.request.post(`${APP}/api/workout-exercises/${guideeExo}/sets`, {
    data: { id: randomUUID(), weightKg: 182.5, reps: 12, drops: [{ weightKg: 147.5, reps: 10 }, { weightKg: 117.5, reps: 8 }] },
  });
  const plein5 = await compte(process.env.CAPTURES_EMAIL); // séance reprise du serveur, avec la série dégressive
  await controler(plein5, `/seance/${guidee}`, 'seance-degressif', (page) => page.getByRole('button', { name: /^Corriger la série 1/ }).waitFor());
  await controler(plein5, `/seance/${guidee}`, 'seance-baisser', async (page) => {
    await page.getByRole('button', { name: 'Baisser la charge, sans pause' }).click();
    await page.getByRole('dialog').waitFor();
    await page.waitForTimeout(300);
  });
} finally {
  await plein4.request.delete(`${APP}/api/workouts/${guidee}`);
}
// Série PR (doré) : même bord gauche que les autres lignes, jamais collée au bord de l'écran.
const plein7 = await compte(process.env.CAPTURES_EMAIL);
const avecPr = randomUUID();
const avecPrExo = randomUUID();
await plein7.request.post(`${APP}/api/workouts`, { data: { id: avecPr, startedAt: new Date().toISOString() } });
await plein7.request.post(`${APP}/api/workouts/${avecPr}/exercises`, { data: { id: avecPrExo, exerciseId: 399 } });
for (const [weightKg, reps] of [[60, 8], [500, 5], [60, 8]]) await plein7.request.post(`${APP}/api/workout-exercises/${avecPrExo}/sets`, { data: { id: randomUUID(), weightKg, reps } });
try {
  await controler(plein7, `/seance/${avecPr}`, 'seance-ligne-pr', async (page) => {
    await page.locator('.serie--or').waitFor();
    const bords = await page.evaluate(() => [...document.querySelectorAll('.series li')].map((li) => Math.round(li.firstElementChild.getBoundingClientRect().left)));
    if (new Set(bords).size !== 1 || bords[0] < 16) {
      fautes += 1;
      console.log(`✗ ligne PR décalée : bords gauches ${bords.join(', ')} px (attendu : tous égaux, 16 px au moins)`);
    }
  });
} finally {
  await plein7.request.delete(`${APP}/api/workouts/${avecPr}`);
}
// Bilan : une vraie fin de séance dans l'app (le bilan est lu sur le téléphone).
const plein6 = await compte(process.env.CAPTURES_EMAIL);
await controler(plein6, '/', 'bilan', async (page) => {
  await page.waitForLoadState('networkidle'); // fin de la séance d'avant envoyée
  const id = randomUUID();
  await page.request.post(`${APP}/api/workouts`, { data: { id, startedAt: new Date(Date.now() - 50 * 60_000).toISOString() } });
  for (const exerciseId of [SEANCE_EXO, 41]) await page.request.post(`${APP}/api/workouts/${id}/exercises`, { data: { id: randomUUID(), exerciseId } });
  await page.goto(`${APP}/seance/${id}`);
  await page.getByLabel('Répétitions').first().waitFor();
  await page.waitForLoadState('networkidle'); // repères arrivés : le formulaire n'est plus remonté
  const poids = page.getByLabel('Poids (kg)');
  if (await poids.count()) await poids.fill('40');
  await page.getByLabel('Répétitions').fill('10');
  await page.getByRole('button', { name: /^Valider \d/ }).click();
  await page.getByRole('button', { name: 'Terminer', exact: true }).click();
  await page.getByRole('button', { name: 'Terminer et enregistrer' }).click();
  await page.getByRole('heading', { name: 'Séance finie' }).waitFor();
  await page.waitForLoadState('networkidle');
});

// ── MAEL-479 : /bienvenue, « Toi », poids ──
const plein8 = await compte(process.env.CAPTURES_EMAIL);
await plein8.request.patch(`${APP}/api/me`, { data: { goal: 'strength', intensity: 'normal', level: 'intermediate', heightCm: 178 } });
const { items: pesees } = await (await plein8.request.get(`${APP}/api/me/weights`)).json();
if (!pesees.length) for (const [measuredOn, weightKg] of [['2026-11-02', 82.4], ['2026-11-20', 81.6], ['2026-12-05', 80.9], ['2026-12-21', 80.2]]) {
  await plein8.request.post(`${APP}/api/me/weights`, { data: { measuredOn, weightKg } });
}
await controler(vide, '/bienvenue', 'bienvenue');
await controler(vide, '/bienvenue', 'bienvenue-erreurs', async (page) => {
  await page.getByLabel('Taille', { exact: true }).fill('1780');
  await page.getByLabel('Poids', { exact: true }).fill('8');
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByText('Taille en cm').waitFor();
});
await controler(plein8, '/profil', 'profil-toi');
await controler(plein8, '/profil/toi', 'toi');
await controler(plein8, '/profil/poids', 'poids');
await controler(plein8, '/profil/poids', 'poids-corriger', async (page) => {
  await page.getByRole('button', { name: /^Corriger la pesée/ }).first().click();
  await page.getByRole('button', { name: 'Supprimer' }).waitFor();
});

await browser.close();
console.log(fautes ? `${fautes} débordement(s)` : 'aucun débordement');
process.exitCode = fautes ? 1 : 0;
