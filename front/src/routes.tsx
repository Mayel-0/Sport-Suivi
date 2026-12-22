import type { RouteObject } from 'react-router';
import { Layout } from './Layout';
import { ExercisePage } from './pages/ExercisePage';
import { ExercisesPage } from './pages/ExercisesPage';
import { HistoryPage } from './pages/HistoryPage';
import { HomePage } from './pages/HomePage';
import { LoginPage } from './pages/LoginPage';
import { Page } from './pages/Page';
import { ProfilePage } from './pages/ProfilePage';
import { WorkoutDetailPage } from './pages/WorkoutDetailPage';
import { WorkoutPage } from './pages/WorkoutPage';
import { RequireAuth } from './RequireAuth';

// Routes de la section 4 du contexte. Tout est privé sauf /login.
// /alimentation (lot 2) est déclarée mais absente de la barre de navigation.
export const routes: RouteObject[] = [
  { path: '/login', element: <LoginPage /> },
  {
    element: <RequireAuth />,
    children: [
      {
        element: <Layout />,
        children: [
          { index: true, element: <HomePage /> },
          { path: 'seance/:id', element: <WorkoutPage /> },
          { path: 'exercices', element: <ExercisesPage /> },
          { path: 'exercices/:id', element: <ExercisePage /> },
          { path: 'historique', element: <HistoryPage /> },
          { path: 'historique/:id', element: <WorkoutDetailPage /> },
          { path: 'alimentation', element: <Page title="Alimentation" /> },
          { path: 'profil', element: <ProfilePage /> },
          { path: '*', element: <Page title="Page introuvable" /> },
        ],
      },
    ],
  },
];
