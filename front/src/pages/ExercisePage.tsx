import { Link, useParams } from 'react-router';
import { ApiError, loadErrorText, type Muscle } from '../api';
import { useExercise } from '../catalog';
import { ExerciseHistory } from '../workout/ExerciseHistory';
import { Page } from './Page';

const KIND_LABEL = { weighted: 'Avec charge', bodyweight: 'Poids du corps' } as const;

/** Fiche machine : matériel, muscles, dernière fois, PR et historique. */
export function ExercisePage() {
  const { id } = useParams();
  const { data: exercise, error, isPending, refetch } = useExercise(id);

  if (isPending) {
    return (
      <Page title="Fiche machine">
        <p role="status">Chargement…</p>
      </Page>
    );
  }
  if (error) {
    const notFound = error instanceof ApiError && error.status === 404;
    return (
      <Page title={notFound ? 'Exercice introuvable' : 'Fiche machine'}>
        {notFound ? (
          <p>Cet exercice n’existe pas ou n’est pas dans votre catalogue.</p>
        ) : (
          <div role="alert">
            <p>{loadErrorText(error)}</p>
            <button type="button" onClick={() => refetch()}>
              Réessayer
            </button>
          </div>
        )}
        <Link to="/exercices">Retour au catalogue</Link>
      </Page>
    );
  }

  return (
    <Page title={exercise.name}>
      {exercise.originalName && <p lang="en">{exercise.originalName}</p>}
      <dl className="exercise-facts">
        {exercise.isCustom && (
          <>
            <dt>Catalogue</dt>
            <dd>Ma machine</dd>
          </>
        )}
        {exercise.equipmentName && (
          <>
            <dt>Matériel</dt>
            <dd>{exercise.equipmentName}</dd>
          </>
        )}
        <dt>Type</dt>
        <dd>{KIND_LABEL[exercise.kind]}</dd>
      </dl>
      <MuscleList title="Muscles principaux" muscles={exercise.primaryMuscles} role="primary" />
      <MuscleList title="Muscles secondaires" muscles={exercise.secondaryMuscles} role="secondary" />
      <ExerciseHistory exerciseId={exercise.id} kind={exercise.kind} />
      <Link to="/exercices">Retour au catalogue</Link>
    </Page>
  );
}

interface MuscleListProps {
  title: string;
  muscles: Muscle[];
  role: 'primary' | 'secondary';
}

/** data-muscle / data-role : codes pour colorier le corps dessiné par Léa. */
function MuscleList({ title, muscles, role }: MuscleListProps) {
  if (!muscles.length) return null;
  return (
    <section aria-labelledby={`muscles-${role}`}>
      <h2 id={`muscles-${role}`}>{title}</h2>
      <ul>
        {muscles.map((m) => (
          <li key={m.slug} data-muscle={m.slug} data-role={role}>
            {m.name}
          </li>
        ))}
      </ul>
    </section>
  );
}
