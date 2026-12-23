import { keepPreviousData, useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { apiGet, ApiError, type Exercise, type ExercisePage, type ExerciseStats, type Muscle } from './api';

const PAGE_SIZE = 30;

export interface ExerciseFilters {
  q: string;
  muscle: string;
  equipment?: string;
}

export function useMuscleGroups() {
  return useQuery({
    queryKey: ['muscle-groups'],
    queryFn: () => apiGet<Muscle[]>('/muscle-groups'),
    staleTime: Infinity, // liste fixe côté serveur
  });
}

/** Recherche paginée : « Afficher plus » charge la page suivante. */
export function useExerciseSearch({ q, muscle, equipment = '' }: ExerciseFilters) {
  return useInfiniteQuery({
    queryKey: ['exercises', { q, muscle, equipment }],
    queryFn: ({ pageParam }) => {
      const params = new URLSearchParams({ limit: String(PAGE_SIZE), offset: String(pageParam) });
      if (q) params.set('q', q);
      if (muscle) params.set('muscle', muscle);
      if (equipment) params.set('equipment', equipment);
      return apiGet<ExercisePage>(`/exercises?${params}`);
    },
    initialPageParam: 0,
    getNextPageParam: (last, pages) => {
      const loaded = pages.reduce((n, page) => n + page.items.length, 0);
      return loaded < last.total ? loaded : undefined;
    },
    placeholderData: keepPreviousData, // la liste ne clignote pas à chaque lettre tapée
  });
}

export function useExercise(id: string | undefined) {
  return useQuery({
    queryKey: ['exercise', id],
    queryFn: () => apiGet<Exercise>(`/exercises/${id}`),
    // 404 : exercice inexistant ou d'un autre compte, inutile de réessayer.
    retry: (count, err) => !(err instanceof ApiError && err.status === 404) && count < 1,
  });
}

/** Valeur qui ne suit `value` qu'après `delayMs` sans changement (frappe au clavier). */
export function useDebounced<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);
  return debounced;
}

/** Dernière fois, PR et historique d'un exercice. */
export function useExerciseStats(id: number | string | undefined) {
  return useQuery({
    queryKey: ['exercise-stats', String(id)],
    queryFn: () => apiGet<ExerciseStats>(`/exercises/${id}/stats`),
    enabled: id !== undefined,
    retry: (count, err) => !(err instanceof ApiError && err.status === 404) && count < 1,
  });
}
