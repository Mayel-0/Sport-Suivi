import { keepPreviousData, useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { apiGet, ApiError, type Exercise, type ExercisePage, type ExerciseStats, type Muscle } from './api';
import { pageOf, searchCatalog } from './offline/local';
import { offlineView, packUpdatedAt, statsWithLocal } from './offline/pack';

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
    initialData: () => offlineView()?.muscleGroups,
  });
}

/**
 * Recherche paginée : « Afficher plus » charge la page suivante. Catalogue entier sur le téléphone
 * (paquet hors ligne) : cherché sur place, sans réseau ni attente ; sinon, l'API.
 */
export function useExerciseSearch({ q, muscle, equipment = '' }: ExerciseFilters) {
  return useInfiniteQuery({
    queryKey: ['exercises', { q, muscle, equipment }],
    queryFn: ({ pageParam }) => {
      const catalog = offlineView()?.catalog;
      if (catalog) return pageOf(searchCatalog(catalog, { q, muscle, equipment }), pageParam, PAGE_SIZE);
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
    // Machine du paquet : affichée tout de suite, le réseau la met à jour ensuite.
    initialData: () => offlineView()?.catalog.find((e) => String(e.id) === id),
    initialDataUpdatedAt: packUpdatedAt,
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
    // Séances terminées sur le téléphone, pas encore envoyées : comptées quand même.
    queryFn: async () => statsWithLocal(Number(id), await apiGet<ExerciseStats>(`/exercises/${id}/stats`)),
    enabled: id !== undefined,
    initialData: () => localStats(id),
    initialDataUpdatedAt: packUpdatedAt,
    retry: (count, err) => !(err instanceof ApiError && err.status === 404) && count < 1,
  });
}

/** Stats gardées sur le téléphone ; machine du catalogue jamais faite : aucune performance. */
function localStats(id: number | string | undefined): ExerciseStats | undefined {
  const view = offlineView();
  if (!view || id === undefined) return undefined;
  const stats = view.stats[String(id)];
  if (stats) return stats;
  const exercise = view.catalog.find((e) => String(e.id) === String(id));
  if (!exercise) return undefined;
  const muscles = { primary: exercise.primaryMuscles.map((m) => m.slug), secondary: exercise.secondaryMuscles.map((m) => m.slug) };
  return { last: null, pr: null, e1rm: null, history: [], stepKg: null, incrementKg: null, setScheme: null, muscles };
}
