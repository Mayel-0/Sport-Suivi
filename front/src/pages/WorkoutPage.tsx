import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { ApiError, apiGet, loadErrorText, type Workout } from '../api';
import { useExerciseStats } from '../catalog';
import { abandonWorkout, finishWorkout, removeExercise, removeSet, rememberStats, resumeServerWorkout } from '../workout/actions';
import { prSetIds } from '../workout/records';
import type { LocalExercise, LocalWorkout } from '../workout/store';
import { useLocalState } from '../workout/useLocalState';
import { AddExercise } from '../workout/AddExercise';
import { ConfirmButton } from '../workout/ConfirmButton';
import { PreviousPerformance } from '../workout/PreviousPerformance';
import { SetForm } from '../workout/SetForm';
import { formatSet } from '../workout/format';
import { Page } from './Page';

/**
 * Séance en cours. Tout est lu et écrit sur le téléphone (IndexedDB) : l'écran marche sans réseau,
 * les envois partent quand il revient. Structure seule, le style vient de Léa.
 */
export function WorkoutPage() {
  const { id } = useParams();
  const local = useLocalState();

  if (!local) {
    return (
      <Page title="Séance en cours">
        <p role="status">Chargement…</p>
      </Page>
    );
  }
  if (local.active && local.active.id === id) return <ActiveWorkout workout={local.active} />;
  return <OtherWorkout id={id!} hasActive={local.active !== null} />;
}

function ActiveWorkout({ workout }: { workout: LocalWorkout }) {
  const navigate = useNavigate();
  const started = new Date(workout.startedAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });

  return (
    <Page title="Séance en cours">
      <p>Commencée à {started}</p>
      {workout.exercises.length === 0 && <p>Ajoutez un premier exercice.</p>}
      {workout.exercises.map((exercise) => (
        <ExerciseBlock key={exercise.id} exercise={exercise} />
      ))}
      <AddExercise />
      <div className="workout-actions">
        <button
          type="button"
          onClick={async () => {
            await finishWorkout();
            navigate('/', { replace: true });
          }}
        >
          Terminer la séance
        </button>
        <ConfirmButton
          label="Abandonner la séance"
          warning="La séance et toutes ses séries seront supprimées."
          confirmLabel="Supprimer la séance"
          onConfirm={async () => {
            await abandonWorkout();
            navigate('/', { replace: true });
          }}
        />
      </div>
    </Page>
  );
}

function ExerciseBlock({ exercise }: { exercise: LocalExercise }) {
  const stats = useExerciseStats(exercise.exerciseId);
  const headingId = `exercise-${exercise.id}`;

  // Gardés avec la séance : la dernière fois et le PR restent là hors ligne et après fermeture.
  useEffect(() => {
    if (stats.data && !exercise.previous) void rememberStats(exercise.id, stats.data);
  }, [stats.data, exercise.id, exercise.previous]);

  const withPrevious = { ...exercise, previous: exercise.previous ?? stats.data };
  const prs = prSetIds(withPrevious);
  const lastSet = exercise.sets.at(-1);

  return (
    <section aria-labelledby={headingId} className="workout-exercise">
      <h2 id={headingId}>{exercise.name}</h2>
      <PreviousPerformance stats={withPrevious.previous} kind={exercise.kind} loading={stats.isPending} />
      {exercise.sets.length > 0 && (
        <ol className="workout-sets">
          {exercise.sets.map((set, index) => (
            <li key={set.id} data-pr={prs.has(set.id) || undefined}>
              {formatSet(set)}
              {set.isWarmup && ' · échauffement'}
              {prs.has(set.id) && <strong> · Nouveau PR</strong>}
              <button type="button" onClick={() => removeSet(exercise.id, set.id)} aria-label={`Supprimer la série ${index + 1}`}>
                Supprimer
              </button>
            </li>
          ))}
        </ol>
      )}
      <p role="status" className="workout-pr-announce">
        {lastSet && prs.has(lastSet.id) ? `Nouveau PR : ${formatSet(lastSet)}` : ''}
      </p>
      {/* key : le formulaire repart de la série qu'on vient de valider, ou de la dernière fois dès qu'elle arrive. */}
      <SetForm key={`${exercise.sets.length}-${withPrevious.previous ? 'known' : 'unknown'}`} exercise={withPrevious} />
      <ConfirmButton
        label={`Retirer ${exercise.name}`}
        warning="L'exercice et ses séries seront retirés de la séance."
        confirmLabel="Retirer l'exercice"
        onConfirm={() => removeExercise(exercise.id)}
      />
    </section>
  );
}

/** Lien vers une séance qui n'est pas celle en cours sur ce téléphone. */
function OtherWorkout({ id, hasActive }: { id: string; hasActive: boolean }) {
  const query = useQuery({
    queryKey: ['workout', id],
    queryFn: () => apiGet<Workout>(`/workouts/${id}`),
    retry: (count, err) => !(err instanceof ApiError && err.status === 404) && count < 1,
  });

  const canResume = !hasActive && query.data && !query.data.finishedAt;
  // Sans effet si une séance est déjà en cours sur le téléphone : rejouer est sans danger.
  useEffect(() => {
    if (canResume) void resumeServerWorkout(query.data);
  }, [canResume, query.data]);

  if (query.isPending || canResume) {
    return (
      <Page title="Séance">
        <p role="status">Chargement…</p>
      </Page>
    );
  }
  if (query.error) {
    const notFound = query.error instanceof ApiError && query.error.status === 404;
    return (
      <Page title={notFound ? 'Séance introuvable' : 'Séance'}>
        <p role={notFound ? undefined : 'alert'}>{notFound ? 'Cette séance n’existe pas.' : loadErrorText(query.error)}</p>
        <Link to="/">Retour à l’accueil</Link>
      </Page>
    );
  }
  return (
    <Page title="Séance">
      <p>{query.data.finishedAt ? 'Cette séance est terminée.' : 'Une autre séance est déjà en cours sur ce téléphone.'}</p>
      <Link to="/">Retour à l’accueil</Link>
    </Page>
  );
}
