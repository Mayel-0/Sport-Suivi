// Mouvements de Léa (MAEL-473) vérifiés dans Chrome : classe posée, durée et courbe calculées, jamais bloquant.
// Usage : node mouvements-v41.mjs <fichier.md>  (app sur :5471, compte CAPTURES_EMAIL ; ouvre puis supprime une séance)
import { writeFileSync } from 'node:fs';
import { chromium } from 'playwright-core';

const APP = 'http://localhost:5471';
const lignes = [];
let echecs = 0;
const noter = (geste, attendu, obtenu) => {
  const ok = obtenu === attendu;
  if (!ok) echecs++;
  lignes.push(`| ${geste} | ${attendu} | ${ok ? 'ok' : obtenu} |`);
};
const anim = (page, sel) =>
  page.evaluate((s) => {
    const el = document.querySelector(s);
    if (!el) return 'absent';
    const st = getComputedStyle(el);
    return `${st.animationName} ${st.animationDuration} ${st.animationTimingFunction} ${st.animationDelay}`;
  }, sel);

const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' });
for (const reduit of [false, true]) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: reduit ? 'reduce' : 'no-preference' });
  await ctx.request.post(`${APP}/api/auth/login`, { headers: { Origin: APP }, data: { email: process.env.CAPTURES_EMAIL, password: process.env.CAPTURES_MDP } });
  const page = await ctx.newPage();
  const m = reduit ? ' (réduit)' : '';
  const fondu = 'm-fondu 0.12s linear 0s';
  await page.goto(`${APP}/`);
  await page.locator('.nav-bas').waitFor();

  await page.getByRole('link', { name: 'Exercices' }).click();
  await page.locator('.liste a').first().waitFor();
  noter(`onglet${m}`, reduit ? fondu : 'm-fondu 0.16s cubic-bezier(0.2, 0.8, 0.2, 1) 0s', await anim(page, '.vue-onglet > .tete'));
  noter(`navigation basse immobile${m}`, 'none 0s ease 0s', await anim(page, '.vue-onglet > .bas'));
  await page.locator('.liste a').first().click();
  await page.locator('.fiche').waitFor();
  noter(`vers un détail${m}`, reduit ? fondu : 'm-avant 0.22s cubic-bezier(0.2, 0.8, 0.2, 1) 0s', await anim(page, '.vue-avant > .fiche'));
  await page.getByRole('link', { name: 'Retour au catalogue' }).click();
  await page.locator('.liste a').first().waitFor();
  noter(`chevron retour${m}`, reduit ? fondu : 'm-arriere 0.22s cubic-bezier(0.2, 0.8, 0.2, 1) 0s', await anim(page, '.vue-arriere > .tete'));
  await page.locator('.liste a').first().click();
  await page.locator('.fiche').waitFor();
  await page.goBack();
  await page.locator('.liste a').first().waitFor();
  // Chrome sur ordinateur : retour sans animation du navigateur, donc animé par l'app (sur iPhone, rien : voir le test unitaire).
  noter(`retour du navigateur${m}`, reduit ? fondu : 'm-arriere 0.22s cubic-bezier(0.2, 0.8, 0.2, 1) 0s', await anim(page, '.vue-arriere > .tete'));

  // Appui : échelle .97 en 120 ms, rien en mouvement réduit.
  const btn = page.locator('.nav-bas a').first();
  const appui = await page.locator('.btn').first().evaluate((el) => getComputedStyle(el).transition);
  noter(`appui, transition${m}`, 'transform 0.16s cubic-bezier(0.2, 0.8, 0.2, 1)', appui);
  void btn;

  // Séance : deux appuis à moins de 500 ms = une série (rebond), la ligne est là avant l'animation ;
  // un appui 600 ms plus tard en ajoute une deuxième.
  await page.goto(`${APP}/`);
  await page.getByRole('button', { name: /^Commencer/ }).first().click();
  await page.locator('.valider').waitFor();
  const valider = page.locator('.valider');
  await valider.click();
  await valider.click({ delay: 0 });
  await page.waitForTimeout(100);
  const apresRebond = await page.locator('.serie').count();
  noter(`deux appuis rapides${m}`, '1 série', apresRebond === 1 ? '1 série' : `${apresRebond} séries`);
  noter(`série validée${m}`, reduit ? fondu : 'm-pose 0.18s cubic-bezier(0.2, 0.8, 0.2, 1) 0s', await anim(page, '.serie-neuve'));
  await page.waitForTimeout(600);
  await valider.click();
  await page.locator('.serie').nth(1).waitFor();
  noter(`appui après 600 ms${m}`, '2 séries', `${await page.locator('.serie').count()} séries`);

  // Feuille : montée, puis fermeture sans attente (dialogue retiré tout de suite, copie inerte qui descend).
  await page.locator('.serie').first().click();
  await page.getByRole('dialog').waitFor();
  noter(`feuille qui monte${m}`, reduit ? fondu : 'm-monte 0.24s cubic-bezier(0.2, 0.8, 0.2, 1) 0s', await anim(page, '.voile .feuille'));
  noter(`voile${m}`, 'm-fondu 0.2s linear 0s', await anim(page, '.voile'));
  // Durée de vie de la copie mesurée dans la page (sans les allers-retours de Playwright).
  await page.evaluate(() => {
    window.__copie = {};
    new MutationObserver((ms) => {
      for (const mu of ms) {
        for (const n of mu.addedNodes) if (n.classList?.contains('ferme')) window.__copie.debut = performance.now();
        for (const n of mu.removedNodes) if (n.classList?.contains('ferme')) window.__copie.fin = performance.now();
      }
    }).observe(document.body, { childList: true, subtree: true });
  });
  await page.getByRole('button', { name: 'Fermer' }).click();
  const etat = await page.evaluate(() => ({ dialogue: [...document.querySelectorAll('[role="dialog"]')].filter((d) => !d.closest('.ferme')).length, copie: document.querySelectorAll('.voile.ferme[aria-hidden="true"]').length }));
  noter(`fermeture : dialogue retiré tout de suite${m}`, '0 dialogue, 1 copie', `${etat.dialogue} dialogue, ${etat.copie} copie`);
  noter(`feuille qui descend${m}`, reduit ? 'm-efface 0.12s linear 0s' : 'm-descend 0.18s cubic-bezier(0.4, 0, 1, 1) 0s', await anim(page, '.voile.ferme .feuille'));
  await page.locator('.voile.ferme').waitFor({ state: 'detached' });
  const vie = await page.evaluate(() => Math.round(window.__copie.fin - window.__copie.debut));
  noter(`copie retirée à animationend${m}`, reduit ? 'vers 120 ms' : 'vers 180 ms', Math.abs(vie - (reduit ? 120 : 180)) <= 40 ? (reduit ? 'vers 120 ms' : 'vers 180 ms') : `${vie} ms`);

  // PR battu : bloc « Nouveau PR » (250 ms), marque PR 60 ms après.
  await page.locator('.saisie input').first().fill('400');
  await page.waitForTimeout(600); // un vrai geste, pas un rebond (500 ms) après la série précédente
  await page.locator('.valider').click();
  await page.locator('.record').waitFor();
  noter(`PR battu, bloc${m}`, reduit ? fondu : 'm-record 0.25s cubic-bezier(0.2, 0.8, 0.2, 1) 0s', await anim(page, '.record'));
  noter(`PR battu, marque${m}`, reduit ? fondu : 'm-marque 0.25s cubic-bezier(0.2, 0.8, 0.2, 1) 0.06s', await anim(page, '.marque-pr.neuve'));

  // Fin : la séance de test est supprimée.
  await page.getByRole('button', { name: 'Terminer' }).click();
  await page.getByRole('button', { name: 'Supprimer la séance' }).click();
  await page.getByRole('button', { name: 'Supprimer la séance' }).last().click();
  await page.locator('.ecran-accueil').waitFor();
  await ctx.close();
}
await browser.close();
writeFileSync(process.argv[2], `| Geste | Attendu | Obtenu |\n|---|---|---|\n${lignes.join('\n')}\n`);
console.log(`${lignes.length} contrôles, ${echecs} écart(s)`);
