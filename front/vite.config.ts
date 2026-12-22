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
      // Couleurs et icônes provisoires : à remplacer par la charte de Léa.
      manifest: {
        name: 'Sport-Suivi',
        short_name: 'Sport',
        lang: 'fr',
        start_url: '/',
        display: 'standalone',
        background_color: '#ffffff',
        theme_color: '#222222',
        icons: [{ src: '/icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' }],
      },
      workbox: {
        navigateFallbackDenylist: [/^\/api\//],
        // Catalogue et stats déjà consultés : disponibles en salle sans réseau.
        // Cache vidé à la déconnexion (API_CACHE dans src/auth.ts).
        runtimeCaching: [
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
