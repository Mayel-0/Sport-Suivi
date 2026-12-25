import { useQuery } from '@tanstack/react-query';
import { ApiError, apiGet, DelaiDepasse, isUnauthorized, type Me } from './api';
import { WEIGHTS_CACHE } from './account/poids';
import { clearPack } from './offline/pack';
import { forgetLocalData, pauseSync } from './workout/sync';

export const ME_KEY = ['me'] as const;
const ME_CACHE = 'sport-suivi:me';
/** Ancien cache du service worker pour le catalogue (avant MAEL-480) : vidé s'il reste. */
export const API_CACHE = 'api-catalogue';

/** Dernier /api/me réussi : l'app s'ouvre hors ligne sans renvoyer vers /login. */
export function cachedMe(): Me | undefined {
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
      localStorage.removeItem(WEIGHTS_CACHE);
      void clearPack();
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
    // Serveur muet (10 s) : la page « Réessayer » tout de suite, pas 10 s de plus.
    retry: (count, err) => !isUnauthorized(err) && !(err instanceof DelaiDepasse) && count < 1,
    // Le compte en cache (dataUpdatedAt = 0) est périmé tout de suite ; une réponse du serveur, jamais.
    staleTime: (query) => (query.state.dataUpdatedAt === 0 ? 0 : Infinity),
  });
}

/** Après la déconnexion : plus aucune donnée du compte sur le téléphone. */
export async function forgetAccount(): Promise<void> {
  localStorage.removeItem(ME_CACHE);
  localStorage.removeItem(WEIGHTS_CACHE); // pesées : données personnelles, jamais laissées sur le téléphone
  await forgetLocalData();
  await clearPack(); // catalogue, stats et séances gardés pour le hors-ligne
  if ('caches' in window) await caches.delete(API_CACHE);
}
