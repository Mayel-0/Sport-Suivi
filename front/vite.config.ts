/// <reference types="vitest/config" />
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

export default defineConfig({
  plugins: [
    react(),
    prechargerPolice(),
    VitePWA({
      registerType: 'autoUpdate',
      manifest: {
        name: 'Sport-Suivi',
        short_name: 'Sport',
        lang: 'fr',
        start_url: '/',
        display: 'standalone',
        background_color: '#120f0e',
        theme_color: '#d42219',
        icons: [{ src: '/icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' }],
      },
      workbox: {
        navigateFallbackDenylist: [/^\/api\//],
        // Polices au précache (woff2 seulement, lu par tous les navigateurs visés). Le corps 3D
        // (three.js et le modèle) n'y entre pas : chargé à la demande, puis gardé en cache
        // (noms avec empreinte : une nouvelle version a un autre nom, l'ancienne sort du cache).
        globPatterns: ['**/*.{js,css,html,svg,woff2}'],
        globIgnores: ['**/corps3d-*.js'],
        // Catalogue et stats déjà consultés : disponibles en salle sans réseau.
        // Cache vidé à la déconnexion (API_CACHE dans src/auth.ts).
        runtimeCaching: [
          {
            urlPattern: ({ url }) => /^\/assets\/(corps-[\w-]+\.glb|corps3d-[\w-]+\.js)$/.test(url.pathname),
            handler: 'CacheFirst',
            options: { cacheName: 'corps3d', expiration: { maxEntries: 4 } },
          },
          {
            urlPattern: ({ url, request }) =>
              request.method === 'GET' && /^\/api\/(exercises|muscle-groups)(\/|\?|$)/.test(url.pathname + url.search),
            handler: 'NetworkFirst',
            options: { cacheName: 'api-catalogue', networkTimeoutSeconds: 4, expiration: { maxEntries: 300 } },
          },
        ],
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
