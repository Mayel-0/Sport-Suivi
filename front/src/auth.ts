import { useQuery, type QueryClient } from '@tanstack/react-query';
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

/** Compte gardé sur le téléphone pour la prochaine ouverture (tout de suite, même hors ligne). */
export function rememberMe(me: Me): void {
  try {
    localStorage.setItem(ME_CACHE, JSON.stringify(me));
  } catch {
    // Stockage refusé (navigation privée, plein) : l'ouverture suivante attendra le serveur, rien de plus.
  }
}

/** Augmente à chaque connexion : un 401 parti avant elle ne défait plus rien (3G lente, formulaire déjà là). */
let generation = 0;

async function fetchMe(): Promise<Me> {
  const depart = generation;
  try {
    const me = await apiGet<Me>('/me');
    rememberMe(me);
    return me;
  } catch (err) {
    if (err instanceof ApiError && err.status === 401 && depart === generation) {
      localStorage.removeItem(ME_CACHE);
      localStorage.removeItem(WEIGHTS_CACHE);
      void clearPack();
      pauseSync();
    }
    throw err;
  }
}

/**
 * Session refusée par le serveur, et pas reprise depuis : une connexion réussie (compte reçu après le
 * 401) l'emporte, même si la vérification suivante n'a pas encore répondu (3G lente).
 */
export function sessionRefusee(query: { error: unknown; errorUpdatedAt: number; dataUpdatedAt: number }): boolean {
  return isUnauthorized(query.error) && query.errorUpdatedAt > query.dataUpdatedAt;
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

/**
 * Connexion ou inscription réussie. La vérification de session encore en route est annulée (sa réponse,
 * un 401 d'avant la connexion, renverrait à la connexion). Autre compte qu'avant : rien du précédent en mémoire.
 */
export async function ouvrirSession(client: QueryClient, user: Me): Promise<void> {
  generation++;
  await client.cancelQueries({ queryKey: ME_KEY });
  const avant = client.getQueryData<Me>(ME_KEY);
  if (avant && avant.id !== user.id) client.removeQueries();
  client.setQueryData(ME_KEY, user);
  rememberMe(user);
}

/** Après la déconnexion : plus aucune donnée du compte sur le téléphone. */
export async function forgetAccount(): Promise<void> {
  localStorage.removeItem(ME_CACHE);
  localStorage.removeItem(WEIGHTS_CACHE); // pesées : données personnelles, jamais laissées sur le téléphone
  await forgetLocalData();
  await clearPack(); // catalogue, stats et séances gardés pour le hors-ligne
  if ('caches' in window) await caches.delete(API_CACHE);
}
