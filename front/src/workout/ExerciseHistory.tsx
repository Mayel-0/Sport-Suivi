import { Link } from 'react-router';
import { loadErrorText, type ExerciseKind } from '../api';
import { useExerciseStats } from '../catalog';
import { formatDay, formatSet } from './format';
import { PreviousPerformance } from './PreviousPerformance';

interface ExerciseHistoryProps {
  exerciseId: number;
  kind: ExerciseKind;
}

/** Fiche machine : dernière fois, PR et séances passées sur cet exercice (le compte connecté seul). */
export function ExerciseHistory({ exerciseId, kind }: ExerciseHistoryProps) {
  const { data: stats, error, isPending, refetch } = useExerciseStats(exerciseId);

  if (error) {
    return (
      <div role="alert">
        <p>Performances indisponibles. {loadErrorText(error)}</p>
        <button type="button" onClick={() => refetch()}>
          Réessayer
        </button>
      </div>
    );
  }
  return (
    <>
      <section aria-labelledby="exercise-records">
        <h2 id="exercise-records">Dernière fois et PR</h2>
        <PreviousPerformance stats={stats} kind={kind} loading={isPending} />
      </section>
      {stats && stats.history.length > 0 && (
        <section aria-labelledby="exercise-history">
          <h2 id="exercise-history">Historique</h2>
          <ol>
            {stats.history.map((h) => (
              <li key={h.workoutId}>
                <Link to={`/historique/${h.workoutId}`}>{formatDay(h.date)}</Link> : {h.sets.map(formatSet).join(' · ')}
              </li>
            ))}
          </ol>
        </section>
      )}
    </>
  );
}
