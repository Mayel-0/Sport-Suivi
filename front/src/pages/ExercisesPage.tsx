import { Link, useSearchParams } from 'react-router';
import { loadErrorText, type Exercise } from '../api';
import { useDebounced, useExerciseSearch, useMuscleGroups } from '../catalog';
import { Page } from './Page';

const SEARCH_DELAY_MS = 300;

/** Catalogue. Les filtres vivent dans l'URL : retour depuis une fiche = même liste. */
export function ExercisesPage() {
  const [params, setParams] = useSearchParams();
  const q = params.get('q') ?? '';
  const muscle = params.get('muscle') ?? '';
  const search = useExerciseSearch({ q: useDebounced(q.trim(), SEARCH_DELAY_MS), muscle });
  const { data: groups } = useMuscleGroups();

  const setFilter = (name: 'q' | 'muscle', value: string) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (value) next.set(name, value);
        else next.delete(name);
        return next;
      },
      { replace: true },
    );

  const items = search.data?.pages.flatMap((page) => page.items) ?? [];
  const total = search.data?.pages[0]?.total ?? 0;

  return (
    <Page title="Exercices">
      <form role="search" className="catalog-filters" onSubmit={(e) => e.preventDefault()}>
        <label htmlFor="exercise-search">Rechercher une machine ou un exercice</label>
        <input
          id="exercise-search"
          type="search"
          value={q}
          onChange={(e) => setFilter('q', e.target.value)}
          autoComplete="off"
          enterKeyHint="search"
        />
        <label htmlFor="exercise-muscle">Groupe musculaire</label>
        <select id="exercise-muscle" value={muscle} onChange={(e) => setFilter('muscle', e.target.value)}>
          <option value="">Tous</option>
          {groups?.map((g) => (
            <option key={g.slug} value={g.slug}>
              {g.name}
            </option>
          ))}
        </select>
      </form>

      {search.isPending && <p role="status">Chargement…</p>}
      {search.isError && !search.data && (
        <div role="alert">
          <p>{loadErrorText(search.error)}</p>
          <button type="button" onClick={() => search.refetch()}>
            Réessayer
          </button>
        </div>
      )}
      {search.data && (
        <>
          <p role="status">{total === 0 ? 'Aucun exercice ne correspond.' : `${total} exercice${total > 1 ? 's' : ''}`}</p>
          <ul className="exercise-list">
            {items.map((exercise) => (
              <ExerciseItem key={exercise.id} exercise={exercise} />
            ))}
          </ul>
          {search.hasNextPage && (
            <button type="button" onClick={() => search.fetchNextPage()} disabled={search.isFetchingNextPage}>
              {search.isFetchingNextPage ? 'Chargement…' : 'Afficher plus'}
            </button>
          )}
          {search.isFetchNextPageError && <p role="alert">{loadErrorText(search.error)}</p>}
        </>
      )}
    </Page>
  );
}

function ExerciseItem({ exercise }: { exercise: Exercise }) {
  const details = [exercise.equipmentName, exercise.primaryMuscles.map((m) => m.name).join(', ')].filter(Boolean);
  return (
    <li data-muscles={exercise.primaryMuscles.map((m) => m.slug).join(' ')}>
      <Link to={`/exercices/${exercise.id}`}>
        <span className="exercise-list__name">{exercise.name}</span>
        {exercise.isCustom && <span className="exercise-list__badge"> · Ma machine</span>}
        {details.length > 0 && <span className="exercise-list__details">{details.join(' · ')}</span>}
      </Link>
    </li>
  );
}
