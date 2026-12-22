import { useQuery } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { apiGet, type Suggestion } from '../api';
import { HealthStatus } from '../HealthStatus';
import { startSuggestedWorkout, startWorkout } from '../workout/actions';
import { SuggestedWorkout } from '../workout/SuggestedWorkout';
import { formatDay } from '../workout/format';
import { useLocalState } from '../workout/useLocalState';
import { Page } from './Page';

interface WorkoutSummary {
  id: string;
  startedAt: string;
}

/** Séance restée ouverte sur le serveur (autre appareil, déconnexion en pleine séance). */
function useServerActiveWorkout(enabled: boolean) {
  return useQuery({
    queryKey: ['workouts', 'active'],
    queryFn: () => apiGet<{ items: WorkoutSummary[] }>('/workouts?active=true&limit=1'),
    enabled,
    gcTime: 0, // jamais une réponse d'avant : la séance a pu être close depuis
    select: (page) => page.items[0] ?? null,
  });
}

const startTime = (iso: string) =>
  `${formatDay(iso)} à ${new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`;

export function HomePage() {
  const local = useLocalState();
  const navigate = useNavigate();
  // Envois en attente : le serveur n'est pas à jour (une fin de séance peut encore attendre).
  const serverActive = useServerActiveWorkout(local !== undefined && !local.active && local.outbox.length === 0).data;

  // Une nouvelle séance clôt côté serveur celle restée ouverte, à sa dernière série : rien n'est perdu.
  const [starting, setStarting] = useState(false);
  const startingNow = useRef(false); // un double appui arrive avant le nouveau rendu
  const [startFailed, setStartFailed] = useState(false);
  const start = async (exercises?: Suggestion['exercises']) => {
    if (startingNow.current) return; // double appui : une seule séance
    startingNow.current = true;
    setStarting(true);
    setStartFailed(false);
    try {
      const workout = exercises ? await startSuggestedWorkout(exercises) : await startWorkout();
      navigate(`/seance/${workout.id}`);
    } catch {
      setStartFailed(true); // écriture sur le téléphone refusée : rien n'a démarré
    } finally {
      startingNow.current = false;
      setStarting(false);
    }
  };

  if (local?.active) {
    return (
      <Page title="Accueil">
        <Link to={`/seance/${local.active.id}`}>Reprendre la séance</Link>
        <HealthStatus />
      </Page>
    );
  }
  return (
    <Page title="Accueil">
      {serverActive && (
        <p>
          Séance du {startTime(serverActive.startedAt)} pas terminée.{' '}
          <Link to={`/seance/${serverActive.id}`}>Reprendre cette séance</Link>
        </p>
      )}
      {startFailed && <p role="alert">Séance non démarrée : le téléphone n’a pas pu l’enregistrer. Réessayez.</p>}
      {local && <SuggestedWorkout local={local} onAccept={(exercises) => void start(exercises)} starting={starting} />}
      <button type="button" onClick={() => void start()} disabled={!local || starting}>
        {serverActive ? 'Commencer une nouvelle séance' : 'Commencer une séance'}
      </button>
      <HealthStatus />
    </Page>
  );
}
