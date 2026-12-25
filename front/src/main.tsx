import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter, RouterProvider } from 'react-router';
import { DelaiDepasse } from './api';
import { cachedMe } from './auth';
import { startOffline } from './offline/demarrage';
import { loadPack } from './offline/pack';
import { startPwa } from './pwa/etat';
import { surveillerLancement } from './lancement';
import { routes } from './routes';
// Polices de la charte, auto-hébergées (sous-ensemble latin : accents français compris).
import '@fontsource/barlow/latin-400.css';
import '@fontsource/barlow/latin-500.css';
import '@fontsource/barlow/latin-600.css';
import '@fontsource/barlow-condensed/latin-500.css';
import '@fontsource/barlow-condensed/latin-600.css';
import '@fontsource/barlow-condensed/latin-700.css';
import './styles/main.scss';
import { startSync } from './workout/sync';

// Délai dépassé (serveur muet) : pas de nouvel essai automatique, l'erreur et « Réessayer » s'affichent.
const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: (count, err) => !(err instanceof DelaiDepasse) && count < 3 },
    // Hors ligne, une écriture part quand même et échoue tout de suite : l'écran le dit et garde la saisie.
    // Sinon TanStack Query la met en pause (« Enregistrement… » sans fin) et l'envoie seule au retour du réseau.
    mutations: { networkMode: 'always' },
  },
});
const router = createBrowserRouter(routes);
surveillerLancement();
startSync();
startOffline();
startPwa();
// Caches d'avant MAEL-480 (réponses du catalogue, corps 3D à part) : plus utilisés, effacés.
if ('caches' in window) for (const ancien of ['api-catalogue', 'corps3d']) void caches.delete(ancien).catch(() => undefined);

// Données hors ligne lues avant le premier écran : il s'affiche tout de suite, réseau ou pas.
// IndexedDB lent ou bloqué : on n'attend pas plus d'une seconde.
const PACK_WAIT_MS = 1_000;
await Promise.race([loadPack(cachedMe()?.id), new Promise((r) => setTimeout(r, PACK_WAIT_MS))]);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>,
);
