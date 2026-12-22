import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { ApiError, apiGet, loadErrorText, NetworkError, type SplitSlug, type Suggestion } from '../api';
import { rememberSuggestion } from './actions';
import type { LocalState } from './store';

interface SuggestedWorkoutProps {
  local: LocalState;
  /** Accepter : la séance démarre avec ces exercices. */
  onAccept: (exercises: Suggestion['exercises']) => void;
  starting: boolean;
}

/** Proposition reçue du serveur ; sans réseau, la dernière reçue (groupe proposé seulement). */
function useSuggestion(group: SplitSlug | undefined, local: LocalState) {
  const query = useQuery({
    queryKey: ['workouts', 'suggestion', group ?? 'auto'],
    queryFn: async () => {
      const suggestion = await apiGet<Suggestion>(group ? `/workouts/suggestion?group=${group}` : '/workouts/suggestion');
      // Réponse inattendue (page d'un intermédiaire, ancienne API) : traitée comme une panne.
      if (!Array.isArray(suggestion?.exercises) || !Array.isArray(suggestion?.splits)) throw new ApiError(502);
      if (!group) await rememberSuggestion(suggestion);
      return suggestion;
    },
    gcTime: 0, // l'historique a pu changer : jamais une proposition d'avant
    // Hors ligne : la dernière proposition tout de suite, sans attendre trois essais.
    retry: (count, err) => !(err instanceof NetworkError) && count < 1,
  });
  const cached = !group && query.error instanceof NetworkError ? local.suggestion : undefined;
  return { suggestion: query.data ?? cached, offline: !query.data && !!cached, error: query.error, loading: query.isPending };
}

/**
 * Prochaine séance proposée. Chaque choix tient en un geste : l'accepter, changer de groupe,
 * retirer un exercice, ou la refuser pour une séance libre.
 */
export function SuggestedWorkout({ local, onAccept, starting }: SuggestedWorkoutProps) {
  const [group, setGroup] = useState<SplitSlug>();
  const [removed, setRemoved] = useState<number[]>([]);
  const [refused, setRefused] = useState(false);
  const { suggestion, offline, error, loading } = useSuggestion(group, local);

  if (refused) {
    return (
      <button type="button" onClick={() => setRefused(false)}>
        Revoir la proposition
      </button>
    );
  }
  if (loading) return <p role="status">Chargement de la proposition…</p>;
  if (!suggestion) {
    return (
      <div role="alert">
        <p>Proposition indisponible. {loadErrorText(error)}</p>
        {group && (
          <button type="button" onClick={() => setGroup(undefined)}>
            Revenir à la proposition
          </button>
        )}
      </div>
    );
  }

  const exercises = suggestion.exercises.filter((e) => !removed.includes(e.id));
  const choose = (slug: SplitSlug) => {
    setGroup(slug);
    setRemoved([]);
  };
  const otherSplits = suggestion.splits.filter((s) => s.slug !== suggestion.split?.slug);

  return (
    <section aria-labelledby="suggestion-title" className="suggestion">
      <h2 id="suggestion-title">{suggestion.split ? `Séance proposée : ${suggestion.split.name}` : 'Quel groupe aujourd’hui ?'}</h2>
      <p>{suggestion.reason}</p>
      {offline && <p role="status">Hors ligne : dernière proposition reçue.</p>}

      {suggestion.split && (
        <>
          {exercises.length > 0 ? (
            <ul>
              {exercises.map((e) => (
                <li key={e.id}>
                  {e.name}
                  {!e.alreadyDone && ' (nouveau)'}
                  <button type="button" onClick={() => setRemoved([...removed, e.id])} aria-label={`Retirer ${e.name}`}>
                    Retirer
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p>Aucun exercice : ajoutez-les pendant la séance.</p>
          )}
          <button type="button" onClick={() => onAccept(exercises)} disabled={starting}>
            Commencer : {suggestion.split.name}
          </button>
          <button type="button" onClick={() => setRefused(true)}>
            Pas aujourd’hui
          </button>
        </>
      )}

      <div role="group" aria-label={suggestion.split ? 'Autre groupe' : 'Choisir le groupe'}>
        {(suggestion.split ? otherSplits : suggestion.splits).map((s) => (
          <button key={s.slug} type="button" onClick={() => choose(s.slug)} disabled={offline}>
            {s.name}
          </button>
        ))}
      </div>
    </section>
  );
}
