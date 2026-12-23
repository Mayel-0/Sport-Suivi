import { useId, useState } from 'react';
import { loadErrorText, type Exercise } from '../api';
import { useDebounced, useExercise, useExerciseSearch } from '../catalog';
import { Feuille } from '../ui/Feuille';
import { Icon } from '../ui/Icon';
import { formatSet } from './format';

const SEARCH_DELAY_MS = 250;
const RESULTS_SHOWN = 8;

interface AddExerciseSheetProps {
  /** Exercice affiché : sans recherche, la feuille propose ceux de son muscle principal. */
  currentExerciseId?: number;
  onAdd: (exercise: Exercise) => void;
  onClose: () => void;
}

/** Ajout d'un exercice : recherche, ou les exercices du groupe en cours, avec la dernière fois. */
export function AddExerciseSheet({ currentExerciseId, onAdd, onClose }: AddExerciseSheetProps) {
  const id = useId();
  const [q, setQ] = useState('');
  const query = useDebounced(q.trim(), SEARCH_DELAY_MS);
  const current = useExercise(currentExerciseId === undefined ? undefined : String(currentExerciseId));
  const muscle = query ? '' : (current.data?.primaryMuscles[0]?.slug ?? '');
  const search = useExerciseSearch({ q: query, muscle });
  const results = (search.data?.pages[0].items ?? []).filter((e) => e.id !== currentExerciseId).slice(0, RESULTS_SHOWN);

  return (
    <Feuille titre="Ajouter un exercice" onFermer={onClose}>
      <div className="champ">
        <label htmlFor={`${id}-q`} className="visuellement-cache">
          Chercher
        </label>
        <input id={`${id}-q`} type="search" placeholder="Chercher une machine" value={q} onChange={(e) => setQ(e.target.value)} autoComplete="off" />
      </div>
      {search.isPending && <p role="status">Chargement…</p>}
      {search.error && !search.data && <p role="alert">{loadErrorText(search.error)}</p>}
      {search.data && results.length === 0 && <p role="status">Aucun exercice trouvé.</p>}
      {results.length > 0 && (
        <ul className="choix">
          {results.map((exercise) => (
            <li key={exercise.id}>
              <button type="button" onClick={() => onAdd(exercise)} aria-label={`Ajouter ${exercise.name}`}>
                <span>
                  {exercise.name}
                  <small>
                    {[exercise.equipmentName, exercise.last && `dernière fois ${formatSet(exercise.last)}`].filter(Boolean).join(', ')}
                  </small>
                </span>
                <Icon name="plus" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </Feuille>
  );
}
