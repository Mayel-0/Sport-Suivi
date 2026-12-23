// Captures des maquettes v5 (Léa, MAEL-474). Usage, depuis docs/design :
//   python3 -m http.server 8791 --bind 127.0.0.1 &   puis   node outils/captures-v5.mjs [filtre]
// PLAYWRIGHT_CORE : chemin du paquet playwright-core si absent du projet.
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_CORE || 'playwright-core');

const BASE = 'http://127.0.0.1:8791/';
const OUT = new URL('../captures/v5/', import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const filtre = process.argv[2] || '';

// [nom, page, paramètres]
const ECRANS = [
  ['depart-proposee', 'depart.html', ''],
  ['depart-proposee-3', 'depart.html', 'n=3'],
  ['depart-perso', 'depart.html', 'vue=perso'],
  ['depart-mes', 'depart.html', 'vue=mes'],
  ['depart-mes-vide', 'depart.html', 'vue=mes&etat=vide'],
  ['depart-refaire', 'depart.html', 'etat=refaire'],
  ['seance-type', 'seance.html', 'etat=type'],
  ['seance-pr-proche', 'seance.html', 'etat=proche'],
  ['seance-degressif', 'seance.html', 'etat=degressif'],
  ['seance-pr', 'seance.html', 'etat=pr'],
  ['seance-objectif', 'seance.html', 'etat=objectif'],
  ['seance-pdc', 'seance.html', 'etat=pdc'],
  ['seance-pdc-lest', 'seance.html', 'etat=pdc-lest'],
  ['seance-perso-vide', 'seance.html', 'etat=perso-vide'],
  ['seance-fin-liste', 'seance.html', 'etat=fin-liste'],
  ['seance-ajouter', 'seance.html', 'etat=ajouter'],
  ['seance-ajouter-filtre', 'seance.html', 'etat=ajouter&groupe=dos'],
  ['bilan', 'bilan.html', '', true],
  ['bilan-complement', 'bilan.html', 'etat=complement'],
  ['bilan-sans-pr', 'bilan.html', 'etat=sans-pr'],
  ['bienvenue', 'bienvenue.html', ''],
  ['bienvenue-rempli', 'bienvenue.html', 'etat=rempli'],
  ['profil-toi', 'profil.html', ''],
  ['pictos', 'pictos.html', ''],
];
const TAILLES = [[390, 844], [360, 780]];
const THEMES = ['sombre', 'clair'];

const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' });
let fautes = 0;
for (const [nom, page, q, long] of ECRANS.filter(([n]) => n.includes(filtre))) {
  for (const [w, h] of TAILLES) for (const theme of THEMES) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, reducedMotion: 'reduce' });
    const p = await ctx.newPage();
    p.on('pageerror', (e) => { fautes++; console.error(nom, e.message); });
    await p.goto(`${BASE}${page}?theme=${theme}${q ? '&' + q : ''}`);
    await p.waitForFunction(() => document.body.dataset.pret === 'oui', null, { timeout: 8000 }).catch(() => {});
    await p.waitForTimeout(250);
    const deborde = await p.evaluate(() => document.documentElement.scrollWidth > innerWidth);
    if (deborde) { fautes++; console.error(`débordement horizontal : ${nom} ${w}`); }
    await p.screenshot({ path: `${OUT}${nom}-${w}-${theme}.png`, fullPage: false });
    // Écran long : la page entière, barre du bas posée en fin de page.
    if (long) { await p.addStyleTag({ content: '.bas{position:static}' }); await p.screenshot({ path: `${OUT}${nom}-long-${w}-${theme}.png`, fullPage: true }); }
    await ctx.close();
  }
}
await browser.close();
console.log(fautes ? `${fautes} problème(s)` : 'ok');
process.exit(fautes ? 1 : 0);
