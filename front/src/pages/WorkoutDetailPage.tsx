import { Link, useNavigate, useParams } from 'react-router';
import { ApiError, loadErrorText, type Workout } from '../api';
import { formatDateTime, formatDuration } from '../history/format';
import { useDeleteWorkout, useWorkoutDetail } from '../history/queries';
import { ConfirmButton } from '../workout/ConfirmButton';
import { formatSet } from '../workout/format';
import { useLocalState } from '../workout/useLocalState';
import { Page } from './Page';

/** Détail d'une séance passée, avec suppression confirmée. */
export function WorkoutDetailPage() {
  const { id } = useParams();
  const { data: workout, error, isPending, refetch } = useWorkoutDetail(id);

  if (isPending) {
    return (
      <Page title="Séance">
        <p role="status">Chargement…</p>
      </Page>
    );
  }
  if (error) {
    const notFound = error instanceof ApiError && error.status === 404;
    return (
      <Page title={notFound ? 'Séance introuvable' : 'Séance'}>
        {notFound ? (
          <p>Cette séance n’existe pas ou a été supprimée.</p>
        ) : (
          <div role="alert">
            <p>{loadErrorText(error)}</p>
            <button type="button" onClick={() => refetch()}>
              Réessayer
            </button>
          </div>
        )}
        <Link to="/historique">Retour à l’historique</Link>
      </Page>
    );
  }
  return <WorkoutDetail workout={workout} />;
}

function WorkoutDetail({ workout }: { workout: Workout }) {
  const local = useLocalState();
  const navigate = useNavigate();
  const remove = useDeleteWorkout();
  const duration = formatDuration(workout.startedAt, workout.finishedAt);
  // La séance en cours sur ce téléphone s'abandonne depuis son écran, sinon la file d'envoi la recréerait.
  const isLocalActive = local?.active?.id === workout.id;

  const onDelete = async () => {
    try {
      await remove.mutateAsync(workout.id);
      navigate('/historique', { replace: true });
    } catch {
      // affiché via remove.error ; la séance reste là
    }
  };

  return (
    <Page title={formatDateTime(workout.startedAt)}>
      <p>{duration ? `Durée : ${duration}` : 'Séance en cours'}</p>
      {workout.note && <p>{workout.note}</p>}
      {workout.exercises.length === 0 && <p>Aucun exercice saisi.</p>}
      {workout.exercises.map((e) => {
        const done = e.sets.filter((s) => s.isValidated);
        return (
          <section key={e.id} aria-labelledby={`we-${e.id}`}>
            <h2 id={`we-${e.id}`}>
              <Link to={`/exercices/${e.exerciseId}`}>{e.name}</Link>
            </h2>
            {done.length ? (
              <ol>
                {done.map((s) => (
                  <li key={s.id}>
                    {formatSet(s)}
                    {s.isWarmup && ' (échauffement)'}
                  </li>
                ))}
              </ol>
            ) : (
              <p>Aucune série.</p>
            )}
          </section>
        );
      })}

      {isLocalActive ? (
        <Link to={`/seance/${workout.id}`}>Reprendre la séance</Link>
      ) : (
        <ConfirmButton
          label="Supprimer la séance"
          warning="Supprimer cette séance et toutes ses séries ? Les PR seront recalculés. C’est définitif."
          confirmLabel="Oui, supprimer"
          onConfirm={onDelete}
        />
      )}
      {remove.isError && <p role="alert">Séance non supprimée. {loadErrorText(remove.error)}</p>}
      <Link to="/historique">Retour à l’historique</Link>
    </Page>
  );
}
