// Bandeau « Nouvelle version disponible » et état du serveur dans Profil (MAEL-480, relecture) : 390 et
// 360 px, sombre et clair, encoche d'iPhone installé simulée (59 px en haut, 34 px en bas).
// Prérequis : comme pwa-parcours.mjs (back de test sur 3471, pwa-serveur.mjs sur 5471, builds B et B2).
// Usage : node pwa-bandeau.mjs <dist-B> <dist-B2> <dossier de captures>
import { randomUUID } from 'node:crypto';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright-core';

const APP = 'http://localhost:5471';
const API = 'http://localhost:3471/api';
const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const ZONES = { top: 59, bottom: 34, left: 0, right: 0 };
const [DIST_B, DIST_B2, CAPTURES] = process.argv.slice(2);
if (!CAPTURES) throw new Error('usage : node pwa-bandeau.mjs <dist-B> <dist-B2> <captures>');
mkdirSync(CAPTURES, { recursive: true });

let n = 0;
function ok(condition, message) {
  if (!condition) throw new Error(`ÉCHEC : ${message}`);
  n++;
  console.log(`✓ ${message}`);
}
const servir = (dossier) => fetch(`${APP}/__version`, { method: 'POST', body: JSON.stringify({ dossier: resolve(dossier) }) });

async function compte() {
  const email = `bandeau-${randomUUID().slice(0, 8)}@test.local`;
  const password = randomUUID();
  const res = await fetch(`${API}/auth/register`, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: APP }, body: JSON.stringify({ email, password }) });
  if (!res.ok) throw new Error(`inscription : ${res.status}`);
  return { email, password };
}

const temp = mkdtempSync(join(tmpdir(), 'bandeau-'));
try {
  for (const largeur of [390, 360]) {
    for (const [theme, nom] of [['dark', 'sombre'], ['light', 'clair']]) {
      const cas = `${largeur} px ${nom}`;
      await servir(DIST_B);
      const ctx = await chromium.launchPersistentContext(join(temp, `${largeur}-${nom}`), {
        executablePath: CHROME,
        viewport: { width: largeur, height: 780 },
        deviceScaleFactor: 2,
        locale: 'fr-FR',
        colorScheme: theme,
      });
      const page = ctx.pages()[0] ?? (await ctx.newPage());
      const cdp = await ctx.newCDPSession(page);
      await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: ZONES });
      const { email, password } = await compte();
      await page.goto(`${APP}/login`);
      await page.getByLabel('Email').fill(email);
      await page.locator('input[type=password]').fill(password);
      await page.locator('button[type=submit]').click();
      await page.waitForURL((u) => !u.pathname.startsWith('/login'));
      await page.waitForFunction(() => navigator.serviceWorker?.controller !== null, null, { timeout: 30_000 });

      // Profil : serveur disponible, puis hors connexion sans alerte.
      await page.goto(`${APP}/profil`);
      await page.getByText('Serveur : disponible').waitFor({ timeout: 10_000 });
      ok(true, `${cas} : « Serveur : disponible » en ligne`);
      await ctx.setOffline(true);
      await page.evaluate(() => window.dispatchEvent(new Event('offline')));
      await page.getByText('Serveur : hors connexion').waitFor({ timeout: 5_000 });
      ok((await page.getByRole('alert').count()) === 0, `${cas} : hors connexion, « Serveur : hors connexion » sans alerte`);
      await page.getByText('Serveur : hors connexion').scrollIntoViewIfNeeded();
      await page.screenshot({ path: join(CAPTURES, `profil-serveur-hors-connexion-${largeur}-${nom}.png`) });
      await ctx.setOffline(false);
      await page.evaluate(() => window.dispatchEvent(new Event('online')));

      // Nouvelle version : le bandeau, sous la barre d'état, sur une ligne, bouton icône 48 px.
      await servir(DIST_B2);
      await page.goto(`${APP}/`);
      await page.evaluate(() => navigator.serviceWorker.getRegistration().then((r) => r.update()));
      const bandeau = page.locator('.nouvelle-version');
      await bandeau.waitFor({ timeout: 30_000 });
      const mesures = await page.evaluate(() => {
        const b = document.querySelector('.nouvelle-version');
        const p = b.querySelector('p');
        const bouton = b.querySelector('button');
        const r = (el) => el.getBoundingClientRect();
        const ligne = parseFloat(getComputedStyle(p).lineHeight);
        const titre = document.querySelector('h1');
        return { bas: r(b).bottom, titre: titre ? r(titre).top : Infinity, texte: r(p), bouton: r(bouton), lignes: Math.round(r(p).height / ligne), coupe: p.scrollWidth > p.clientWidth, nom: bouton.getAttribute('aria-label') };
      });
      ok(mesures.lignes === 1 && !mesures.coupe, `${cas} : texte du bandeau sur une seule ligne, entier`);
      ok(mesures.bouton.width >= 48 && mesures.bouton.height >= 48 && mesures.nom === 'Mettre à jour', `${cas} : bouton icône ${Math.round(mesures.bouton.width)} × ${Math.round(mesures.bouton.height)} px, « Mettre à jour »`);
      ok(mesures.texte.top >= ZONES.top && mesures.bouton.top >= ZONES.top - 8, `${cas} : bandeau sous la barre d'état (texte à ${Math.round(mesures.texte.top)} px, zone sûre ${ZONES.top} px)`);
      ok(mesures.titre >= mesures.bas, `${cas} : l'en-tête de l'accueil commence sous le bandeau, sans chevauchement`);
      await page.screenshot({ path: join(CAPTURES, `bandeau-${largeur}-${nom}.png`) });

      // Pendant la mise à jour, l'icône tourne (sauf mouvement réduit, vérifié à part).
      const tourne = page.evaluate(
        () =>
          new Promise((resolveTourne) => {
            new MutationObserver(() => {
              const ico = document.querySelector('.nouvelle-version__maj[aria-busy="true"] .ico');
              if (ico) resolveTourne(getComputedStyle(ico).animationName);
            }).observe(document.body, { attributes: true, subtree: true });
          }),
      );
      await Promise.all([page.waitForEvent('load', { timeout: 30_000 }), page.getByRole('button', { name: 'Mettre à jour', exact: true }).click()]);
      ok((await tourne) === 'maj-tourne', `${cas} : l'icône tourne pendant la mise à jour`);
      await ctx.close();
    }
  }

  // Mouvement réduit : l'icône ne tourne pas.
  const ctx = await chromium.launch({ executablePath: CHROME });
  const page = await ctx.newPage({ reducedMotion: 'reduce' });
  await page.goto(`${APP}/login`);
  const anim = await page.evaluate(() => {
    document.body.insertAdjacentHTML('beforeend', '<div class="nouvelle-version"><p>x</p><button class="btn-ico nouvelle-version__maj" aria-busy="true"><svg class="ico"></svg></button></div>');
    return getComputedStyle(document.querySelector('.nouvelle-version__maj .ico')).animationName;
  });
  ok(anim === 'none', 'mouvement réduit : l’icône ne tourne pas');
  await ctx.close();
  console.log(`\n${n} contrôles réussis.`);
} finally {
  rmSync(temp, { recursive: true, force: true });
}
