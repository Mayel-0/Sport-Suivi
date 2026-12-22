import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';
import { ApiError, apiGet, isUnauthorized, type Me, type Theme } from './api';
import { forgetLocalData, pauseSync } from './workout/sync';

export const ME_KEY = ['me'] as const;
const ME_CACHE = 'sport-suivi:me';
/** Cache du service worker pour le catalogue (vite.config.ts) : vidé à la déconnexion. */
export const API_CACHE = 'api-catalogue';

/** Dernier /api/me réussi : l'app s'ouvre hors ligne sans renvoyer vers /login. */
function cachedMe(): Me | undefined {
  try {
    const me = JSON.parse(localStorage.getItem(ME_CACHE) ?? 'null') as Me | null;
    return me && typeof me.id === 'string' ? me : undefined;
  } catch {
    return undefined;
  }
}

async function fetchMe(): Promise<Me> {
  try {
    const me = await apiGet<Me>('/me');
    localStorage.setItem(ME_CACHE, JSON.stringify(me));
    return me;
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) {
      localStorage.removeItem(ME_CACHE);
      pauseSync();
    }
    throw err;
  }
}

/** Utilisateur connecté. Erreur 401 = pas de session ; hors ligne, le dernier connu. */
export function useMe() {
  return useQuery({
    queryKey: ME_KEY,
    queryFn: fetchMe,
    initialData: cachedMe,
    initialDataUpdatedAt: 0,
    // Un 401 est une réponse, pas une panne : pas de nouvel essai.
    retry: (count, err) => !isUnauthorized(err) && count < 1,
    // Le compte en cache (dataUpdatedAt = 0) est périmé tout de suite ; une réponse du serveur, jamais.
    staleTime: (query) => (query.state.dataUpdatedAt === 0 ? 0 : Infinity),
  });
}

/** Après la déconnexion : plus aucune donnée du compte sur le téléphone. */
export async function forgetAccount(): Promise<void> {
  localStorage.removeItem(ME_CACHE);
  await forgetLocalData();
  if ('caches' in window) await caches.delete(API_CACHE);
}

/** Pose le thème du compte sur <html data-theme="…"> ; les couleurs viennent de la charte de Léa. */
export function useThemeAttribute(theme: Theme | undefined) {
  useEffect(() => {
    document.documentElement.dataset.theme = theme ?? 'system';
  }, [theme]);
}
