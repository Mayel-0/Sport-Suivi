import { useQuery } from '@tanstack/react-query';
import { apiGet, isUnauthorized, type Me } from './api';

export const ME_KEY = ['me'] as const;

/** Utilisateur connecté. Erreur 401 = pas de session. */
export function useMe() {
  return useQuery({
    queryKey: ME_KEY,
    queryFn: () => apiGet<Me>('/me'),
    // Un 401 est une réponse, pas une panne : pas de nouvel essai.
    retry: (count, err) => !isUnauthorized(err) && count < 1,
    staleTime: Infinity,
  });
}
