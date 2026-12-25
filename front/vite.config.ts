/// <reference types="vitest/config" />
import { execSync } from 'node:child_process';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

const API_TARGET = process.env.API_URL ?? 'http://localhost:3000';

// Police du nom « Sport-Suivi » sur l'écran de lancement (index.html) : préchargée, sinon le nom change
// de police pendant l'affichage. Son nom à empreinte n'existe qu'au build : on le lit dans le paquet.
const POLICE_LANCEMENT = 'barlow-condensed-latin-700-normal';
function prechargerPolice(): Plugin {
  return {
    name: 'prechargement-police-lancement',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(_html, ctx) {
        const police = Object.values(ctx.bundle ?? {}).find(
          (f) => f.type === 'asset' && f.fileName.includes(POLICE_LANCEMENT) && f.fileName.endsWith('.woff2'),
        );
        if (!police) throw new Error(`Police ${POLICE_LANCEMENT}.woff2 absente du paquet : préchargement impossible`);
        return [{ tag: 'link', attrs: { rel: 'preload', href: `/${police.fileName}`, as: 'font', type: 'font/woff2', crossorigin: '' }, injectTo: 'head' }];
      },
    },
  };
}

// Version affichée dans Profil et publiée dans /version.json (vérification du réseau avant une purge).
function commitCourt(): string {
  try {
    return execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
  } catch {
    return 'inconnu';
  }
}
const VERSION = { commit: process.env.APP_COMMIT ?? commitCourt(), builtAt: new Date().toISOString() };
function fichierVersion(): Plugin {
  return {
    name: 'fichier-version',
    apply: 'build',
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify(VERSION) });
    },
  };
}

// Couleurs actuelles (tokens de Léa) : barre d'état et écran de lancement de l'app installée.
const THEME = '#d42219';
const FOND = '#120f0e';

export default defineConfig({
  define: {
    __APP_COMMIT__: JSON.stringify(VERSION.commit),
    __APP_BUILT_AT__: JSON.stringify(VERSION.builtAt),
  },
  plugins: [
    react(),
    prechargerPolice(),
    fichierVersion(),
    VitePWA({
      // « prompt » : une nouvelle version attend le « Mettre à jour » de l'utilisateur, jamais de
      // rechargement tout seul (src/pwa/etat.ts). Enregistrement fait par l'app (virtual:pwa-register).
      registerType: 'prompt',
      injectRegister: false,
      // Icône A2 de Léa (MAEL-474) : `npm run icones -w front` régénère les PNG depuis front/icones/.
      includeAssets: ['favicon.svg', 'icons/apple-touch-icon-180.png', 'icons/favicon-32.png'],
      manifest: {
        id: '/',
        scope: '/',
        start_url: '/',
        name: 'Sport-Suivi',
        short_name: 'Sport-Suivi',
        description: 'Suivi de musculation : dernière performance, records et prochaine séance.',
        lang: 'fr',
        dir: 'ltr',
        display: 'standalone',
        orientation: 'portrait',
        background_color: FOND,
        theme_color: THEME,
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: '/icons/maskable-192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
          { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Navigation hors ligne : index.html du précache, sauf l'API (jamais servie par le service worker).
        navigateFallbackDenylist: [/^\/api\//],
        // Tout ce qu'il faut pour marcher en mode avion, y compris le corps 3D (three.js et le modèle) :
        // téléchargés par le service worker après le premier affichage, pas par la page.
        globPatterns: ['**/*.{js,css,html,svg,woff2,glb,png}'],
        maximumFileSizeToCacheInBytes: 8 * 1024 * 1024,
        cleanupOutdatedCaches: true,
        // Première installation : la page ouverte est servie tout de suite (rien à remplacer). Une mise à
        // jour, elle, attend toujours le « Mettre à jour » (pas de skipWaiting).
        clientsClaim: true,
        // Aucune réponse d'API ici (/api/me, export, connexion…) : les données du compte vivent dans
        // IndexedDB, rattachées au compte et effacées à la déconnexion (src/offline/).
        runtimeCaching: [],
      },
    }),
  ],
  // Même origine qu'en production (sport.mael-llado.com/api) : pas de CORS.
  server: { proxy: { '/api': API_TARGET } },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test-setup.ts'],
  },
});
