import { useQuery } from '@tanstack/react-query';
import { ApiError, apiGet, NetworkError, type SplitSlug, type Suggestion } from '../api';
import { offlineView, packUpdatedAt, suggestionWithLocal } from '../offline/pack';
import { rememberSuggestion } from './actions';
import type { LocalState } from './store';

/** Muscles colorés sur la vignette de chaque groupe : mêmes listes que back/src/workouts/suggestion.ts. */
export const MUSCLES_DU_GROUPE: Record<SplitSlug, string[]> = {
  push: ['chest', 'triceps'],
  pull: ['lats', 'traps', 'lower_back', 'biceps', 'forearms'],
  legs: ['quads', 'hamstrings', 'glutes', 'calves', 'adductors', 'abductors'],
  shoulders_abs: ['shoulders', 'abs'],
};

/** Proposition reçue du serveur ; sans réseau, la dernière reçue (groupe proposé seulement). */
export function useSuggestion(group: SplitSlug | undefined, local: LocalState | null | undefined) {
  const query = useQuery({
    queryKey: ['workouts', 'suggestion', group ?? 'auto'],
    queryFn: async () => {
      const suggestion = await apiGet<Suggestion>(group ? `/workouts/suggestion?group=${group}` : '/workouts/suggestion');
      // Réponse inattendue (page d'un intermédiaire, ancienne API) : traitée comme une panne.
      if (!Array.isArray(suggestion?.exercises) || !Array.isArray(suggestion?.splits)) throw new ApiError(502);
      if (!group) await rememberSuggestion(suggestion);
      // Séance faite sans réseau, pas encore envoyée : la proposition en tient compte.
      return group ? suggestion : suggestionWithLocal(suggestion);
    },
    gcTime: 0, // l'historique a pu changer : jamais une proposition d'avant en mémoire
    // Celle du paquet hors ligne (pour ce groupe) tout de suite ; le réseau la remplace dès qu'il répond.
    initialData: () => offlineView()?.suggestions[group ?? 'auto'],
    initialDataUpdatedAt: packUpdatedAt,
    // Hors ligne : la dernière proposition tout de suite, sans attendre trois essais.
    retry: (count, err) => !(err instanceof NetworkError) && count < 1,
  });
  const gardee = query.error instanceof NetworkError ? local?.suggestion : undefined;
  // La proposition gardée ne vaut que pour son propre groupe.
  const cached = !group || gardee?.split?.slug === group ? gardee : undefined;
  return { suggestion: query.data ?? cached, offline: !query.data && !!cached, error: query.error, loading: query.isPending || !local, refetch: query.refetch };
}
