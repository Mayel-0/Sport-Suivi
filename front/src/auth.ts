import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';
import { apiGet, isUnauthorized, type Me, type Theme } from './api';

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

/** Pose le thème du compte sur <html data-theme="…"> ; les couleurs viennent de la charte de Léa. */
export function useThemeAttribute(theme: Theme | undefined) {
  useEffect(() => {
    document.documentElement.dataset.theme = theme ?? 'system';
  }, [theme]);
}
