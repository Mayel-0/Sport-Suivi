import { useId, useState } from 'react';
import { loadErrorText } from '../api';
import { useDebounced, useExerciseSearch } from '../catalog';
import { addExercise } from './actions';

const SEARCH_DELAY_MS = 250;
const RESULTS_SHOWN = 8;

/** Recherche dans le catalogue pour ajouter un exercice à la séance. */
export function AddExercise() {
  const id = useId();
  const [q, setQ] = useState('');
  const query = useDebounced(q.trim(), SEARCH_DELAY_MS);
  const search = useExerciseSearch({ q: query, muscle: '' });
  const results = search.data?.pages[0].items.slice(0, RESULTS_SHOWN) ?? [];

  return (
    <section aria-labelledby={`${id}-title`} className="add-exercise">
      <h2 id={`${id}-title`}>Ajouter un exercice</h2>
      <label htmlFor={`${id}-q`}>Rechercher</label>
      <input id={`${id}-q`} type="search" value={q} onChange={(e) => setQ(e.target.value)} />
      {query && search.error && <p role="alert">{loadErrorText(search.error)}</p>}
      {query && search.data && results.length === 0 && <p>Aucun exercice trouvé.</p>}
      {query && results.length > 0 && (
        <ul>
          {results.map((exercise) => (
            <li key={exercise.id}>
              <button
                type="button"
                onClick={() => {
                  setQ('');
                  void addExercise(exercise);
                }}
              >
                Ajouter {exercise.name}
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
