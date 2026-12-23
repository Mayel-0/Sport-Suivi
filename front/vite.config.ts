/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

const API_TARGET = process.env.API_URL ?? 'http://localhost:3000';

export default defineConfig({
  plugins: [
    react(),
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
