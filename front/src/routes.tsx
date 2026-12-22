import type { RouteObject } from 'react-router';
import { Layout } from './Layout';
import { HomePage } from './pages/HomePage';
import { Page } from './pages/Page';

// Routes de la section 4 du contexte. Contenu vide : écrans à venir.
// /alimentation (lot 2) est déclarée mais absente de la barre de navigation.
export const routes: RouteObject[] = [
  { path: '/login', element: <Page title="Connexion" /> },
  {
    element: <Layout />,
    children: [
      { index: true, element: <HomePage /> },
      { path: 'seance/:id', element: <Page title="Séance en cours" /> },
      { path: 'exercices', element: <Page title="Exercices" /> },
      { path: 'exercices/:id', element: <Page title="Fiche machine" /> },
      { path: 'historique', element: <Page title="Historique" /> },
      { path: 'alimentation', element: <Page title="Alimentation" /> },
      { path: 'profil', element: <Page title="Profil" /> },
      { path: '*', element: <Page title="Page introuvable" /> },
    ],
  },
];
