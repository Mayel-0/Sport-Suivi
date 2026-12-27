import type { RouteObject } from 'react-router';
import { Cadre, Layout } from './Layout';
import { BienvenuePage } from './pages/BienvenuePage';
import { BilanPage } from './pages/BilanPage';
import { DepartPage } from './pages/DepartPage';
import { ExercisePage } from './pages/ExercisePage';
import { ExercisesPage } from './pages/ExercisesPage';
import { HistoryPage } from './pages/HistoryPage';
import { HomePage } from './pages/HomePage';
import { LoginPage } from './pages/LoginPage';
import { Page } from './pages/Page';
import { PoidsPage } from './pages/PoidsPage';
import { ProfilePage } from './pages/ProfilePage';
import { RegisterPage } from './pages/RegisterPage';
import { WorkoutDetailPage } from './pages/WorkoutDetailPage';
import { WorkoutPage } from './pages/WorkoutPage';
import { MesSeancesPage } from './workout/MesSeances';
import { RequireAuth } from './RequireAuth';

// Routes de la section 4 du contexte. Tout est privé sauf /login et /inscription.
// /alimentation (lot 2) est déclarée mais absente de la barre de navigation.
export const routes: RouteObject[] = [
  {
    element: <Cadre />,
    children: [
      { path: '/login', element: <LoginPage /> },
      { path: '/inscription', element: <RegisterPage /> },
    ],
  },
  {
    element: <RequireAuth />,
    children: [
      // Séance : pas de navigation basse, le pouce n'a que Valider.
      {
        element: <Cadre />,
        children: [
          // Départ : une question par écran, sans navigation basse.
          { path: 'depart/:etape', element: <DepartPage /> },
          { path: 'mes-seances', element: <MesSeancesPage /> },
          { path: 'seance/:id', element: <WorkoutPage /> },
          { path: 'seance/:id/bilan', element: <BilanPage /> },
          // Une fois, juste après l'inscription ; « Toi » rouvre le même écran depuis le profil.
          { path: 'bienvenue', element: <BienvenuePage mode="bienvenue" /> },
          { path: 'profil/toi', element: <BienvenuePage mode="toi" /> },
        ],
      },
      {
        element: <Layout />,
        children: [
          { index: true, element: <HomePage /> },
          { path: 'exercices', element: <ExercisesPage /> },
          { path: 'exercices/:id', element: <ExercisePage /> },
          { path: 'historique', element: <HistoryPage /> },
          { path: 'historique/:id', element: <WorkoutDetailPage /> },
          { path: 'alimentation', element: <Page title="Alimentation" /> },
          { path: 'profil', element: <ProfilePage /> },
          { path: 'profil/poids', element: <PoidsPage /> },
          { path: '*', element: <Page title="Page introuvable" /> },
        ],
      },
    ],
  },
];
