import { Link, useNavigate } from 'react-router';
import { HealthStatus } from '../HealthStatus';
import { startWorkout } from '../workout/actions';
import { useLocalState } from '../workout/useLocalState';
import { Page } from './Page';

export function HomePage() {
  const local = useLocalState();
  const navigate = useNavigate();

  const start = async () => {
    const workout = await startWorkout();
    navigate(`/seance/${workout.id}`);
  };

  return (
    <Page title="Accueil">
      {local?.active ? (
        <Link to={`/seance/${local.active.id}`}>Reprendre la séance</Link>
      ) : (
        <button type="button" onClick={start} disabled={!local}>
          Commencer une séance
        </button>
      )}
      <HealthStatus />
    </Page>
  );
}
