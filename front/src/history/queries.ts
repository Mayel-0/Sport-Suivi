import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiDelete, apiGet, ApiError, type Workout, type WorkoutPage } from '../api';

export const HISTORY_PAGE = 20;

/** Séances passées, par pages de 20 (bouton « Voir plus »). */
export function useWorkoutHistory() {
  return useInfiniteQuery({
    queryKey: ['workouts', 'history'],
    queryFn: ({ pageParam }) => apiGet<WorkoutPage>(`/workouts?limit=${HISTORY_PAGE}&offset=${pageParam}`),
    initialPageParam: 0,
    getNextPageParam: (last, pages) => {
      const loaded = pages.reduce((n, p) => n + p.items.length, 0);
      return loaded < last.total && last.items.length > 0 ? loaded : undefined;
    },
  });
}

export function useWorkoutDetail(id: string | undefined) {
  return useQuery({
    queryKey: ['workouts', 'detail', id],
    queryFn: () => apiGet<Workout>(`/workouts/${id}`),
    enabled: id !== undefined,
    retry: (count, err) => !(err instanceof ApiError && err.status === 404) && count < 1,
  });
}

/** Suppression en ligne : PR, dernière fois et proposition sont recalculés par le serveur. */
export function useDeleteWorkout() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiDelete<{ deleted: true }>(`/workouts/${id}`),
    onSuccess: async () => {
      await Promise.all([
        client.invalidateQueries({ queryKey: ['workouts'] }),
        client.invalidateQueries({ queryKey: ['exercise-stats'] }),
      ]);
    },
  });
}
