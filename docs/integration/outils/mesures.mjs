// Compare l'app à la maquette de Léa : position, taille, police et couleur des éléments clés.
// La maquette a une fausse barre d'état de 47 px ; l'app réserve --haut (16 px dans un navigateur).
// Écart vertical attendu : -31 px pour tout ce qui suit l'en-tête.
import { writeFileSync } from 'node:fs';
import { chromium } from 'playwright-core';

const APP = 'http://localhost:5471';
const MAQ = 'http://localhost:8471';
const DECALAGE = -31;
const TOLERANCE = 2;

const ECRANS = [
  { nom: 'connexion', maq: 'connexion.html', app: '/login', connecte: false, el: [['.marque .zone-rouge__aplat', '.marque .zone-rouge__aplat', 'aplat'], ['.marque h1', '.marque h1', 'titre'], ['#email', '#email', 'champ email'], ['.note', '.note', 'note'], ['.bas .btn', '.bas .btn', 'bouton']] },
  { nom: 'accueil', maq: 'accueil.html', app: '/', el: [['.scene .zone-rouge__aplat', '.scene .zone-rouge__aplat', 'aplat'], ['.scene h1', '.scene h1', 'titre'], ['.scene__pourquoi', '.scene__pourquoi', 'raison'], ['.programme h2', '.programme h2', 'Au programme'], ['.programme li', '.programme li', '1re ligne'], ['.nav-bas', '.nav-bas', 'navigation']] },
  { nom: 'seance', maq: 'seance.html', app: 'SEANCE', el: [['.entete .zone-rouge__aplat', '.entete .zone-rouge__aplat', 'aplat'], ['.entete__fin', '.entete__fin', 'Terminer'], ['.entete h1', '.entete h1', 'titre exercice'], ['.repere--pr', '.repere--pr', 'bloc PR'], ['.saisie h2', '.saisie h2', 'Série N'], ['.reglage input', '.reglage input', 'champ kg'], ['.reglage button', '.reglage button', 'bouton −'], ['.apres', '.apres', 'Ensuite'], ['.bas .btn--action', '.bas .btn--action', 'Valider']] },
  { nom: 'fiche', maq: 'fiche-machine.html?secours=1', app: '/exercices/97', el: [['.fiche__rouge', '.fiche .zone-rouge__aplat', 'aplat'], ['.infos h1', '.infos h1', 'titre'], ['.muscles button', '.muscles button', 'muscle principal'], ['.perf', '.perf', 'repères'], ['.perf__val', '.perf__val', 'valeur'], ['.historique h2', '.historique h2', 'Historique'], ['.bas .btn--action', '.bas .btn--action', 'Ajouter']] },
  { nom: 'catalogue', maq: 'catalogue.html', app: '/exercices', el: [['.tete .zone-rouge__aplat', '.tete .zone-rouge__aplat', 'aplat'], ['.tete h1', '.tete h1', 'titre'], ['.recherche input', '.recherche input', 'recherche'], ['.filtres--groupes button', '.filtres--groupes button', 'filtre groupe'], ['.liste h2', '.liste h2', 'Déjà faits'], ['.liste a', '.liste a', '1re ligne']] },
  { nom: 'historique', maq: 'historique.html', app: '/historique', el: [['.tete .zone-rouge__aplat', '.tete .zone-rouge__aplat', 'aplat'], ['.tete h1', '.tete h1', 'titre'], ['.mois h2', '.mois h2', 'mois'], ['.grille span', '.grille span', 'case'], ['.seances a', '.seances a', '1re séance']] },
  { nom: 'profil', maq: 'profil.html', app: '/profil', el: [['.tete .zone-rouge__aplat', '.tete .zone-rouge__aplat', 'aplat'], ['.tete h1', '.tete h1', 'titre'], ['.themes', '.themes', 'thèmes'], ['.lignes h2', '.lignes h2', 'Séances'], ['.credits h2', '.credits h2', 'crédits']] },
];

const mesurer = (page, sel) =>
  page.evaluate((s) => {
    const el = document.querySelector(s);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    const st = getComputedStyle(el);
    return { top: Math.round(r.top), h: Math.round(r.height), w: Math.round(r.width), font: `${st.fontWeight} ${st.fontSize} ${st.fontFamily.split(',')[0]}`, couleur: st.color, fond: st.backgroundColor };
  }, sel);

const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' });
const lignes = [];
let ecarts = 0;
for (const [w, h, theme] of [[390, 844, 'sombre'], [360, 780, 'clair']]) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, colorScheme: theme === 'sombre' ? 'dark' : 'light' });
  const app = await ctx.newPage();
  const maq = await ctx.newPage();
  await app.goto(`${APP}/login`);
  for (const e of ECRANS) {
    if (e.connecte === false) await app.goto(`${APP}/login`);
    if (e.nom === 'accueil') {
      await app.getByLabel('Email').fill(process.env.CAPTURES_EMAIL);
      await app.getByLabel('Mot de passe').fill(process.env.CAPTURES_MDP);
      await app.getByRole('button', { name: 'Se connecter' }).click();
      await app.getByRole('link', { name: 'Accueil' }).waitFor();
      await app.evaluate((t) => fetch('/api/me', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ theme: t }) }), theme === 'sombre' ? 'dark' : 'light');
    }
    if (e.app === 'SEANCE') {
      await app.goto(`${APP}/`);
      await app.getByRole('button', { name: 'Commencer', exact: true }).click();
      // Comme la maquette : un échauffement et deux séries faites, la troisième à saisir.
      await app.getByRole('button', { name: /^Valider \d/ }).waitFor();
      await app.getByRole('button', { name: 'Échauffement', pressed: false }).click();
      await app.getByRole('button', { name: /^Valider \d/ }).click();
      await app.getByRole('button', { name: /^Corriger l’échauffement/ }).waitFor();
      for (const n of [1, 2]) {
        await app.waitForTimeout(600); // au-delà du rebond de 500 ms : une vraie série de plus
        await app.getByRole('button', { name: /^Valider \d/ }).click();
        await app.getByRole('button', { name: new RegExp(`^Corriger la série ${n}`) }).waitFor();
      }
    } else if (e.connecte !== false) {
      await app.goto(`${APP}${e.app}`);
    }
    await app.waitForTimeout(1500);
    await maq.goto(`${MAQ}/${e.maq}${e.maq.includes('?') ? '&' : '?'}theme=${theme}`);
    await maq.waitForTimeout(1500);
    for (const [sm, sa, label] of e.el) {
      const m = await mesurer(maq, sm);
      const a = await mesurer(app, sa);
      if (!m || !a) {
        lignes.push(`| ${e.nom} | ${w} ${theme} | ${label} | ${m ? '' : 'absent maquette'} ${a ? '' : 'absent app'} | | | |`);
        ecarts++;
        continue;
      }
      const dTop = a.top - m.top - DECALAGE;
      const dBas = a.top + a.h - (m.top + m.h) - DECALAGE;
      const absolu = a.top - m.top; // collé au bas de l'écran : même place absolue
      const bas = Math.abs(absolu) <= TOLERANCE;
      const okTop = bas || Math.abs(dTop) <= TOLERANCE || Math.abs(dBas) <= TOLERANCE;
      // Aplat et titre posé dessus : la maquette garde 47 px de barre d'état, l'app 16 px (--haut).
      const okH = Math.abs(a.h - m.h) <= TOLERANCE || Math.abs(a.h - m.h - DECALAGE) <= TOLERANCE || (okTop && Math.abs(dBas) <= TOLERANCE);
      const okFont = a.font === m.font;
      const okCouleur = a.couleur === m.couleur && a.fond === m.fond;
      if (!(okTop && okH && okFont && okCouleur)) ecarts++;
      lignes.push(
        `| ${e.nom} | ${w} ${theme} | ${label} | ${bas ? 'ok (bas)' : okTop ? 'ok' : `${dTop > 0 ? '+' : ''}${dTop} px`} | ${okH ? 'ok' : `${m.h} → ${a.h} px`} | ${okFont ? 'ok' : `${m.font} → ${a.font}`} | ${okCouleur ? 'ok' : `${m.couleur}/${m.fond} → ${a.couleur}/${a.fond}`} |`,
      );
    }
    if (e.app === 'SEANCE') {
      await app.getByRole('button', { name: 'Terminer' }).click();
      await app.getByRole('button', { name: 'Supprimer la séance' }).click();
      await app.getByRole('button', { name: 'Supprimer la séance' }).click();
      await app.getByRole('button', { name: 'Commencer', exact: true }).waitFor();
    }
  }
  await ctx.close();
}
await browser.close();
writeFileSync(
  process.argv[2],
  `| Écran | Taille | Élément | Position | Hauteur | Police | Couleurs |\n|---|---|---|---|---|---|---|\n${lignes.join('\n')}\n`,
);
console.log(`${lignes.length} mesures, ${ecarts} avec écart`);
