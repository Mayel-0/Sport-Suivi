import { useQuery } from '@tanstack/react-query';
import { apiGet, type BodyWeight } from '../api';

export const WEIGHTS_KEY = ['me', 'weights'] as const;
/** Dernière liste lue : la page Poids se lit hors ligne. Effacée à la déconnexion (forgetAccount). */
export const WEIGHTS_CACHE = 'sport-suivi:poids';

function cachedWeights(): BodyWeight[] | undefined {
  try {
    const items = JSON.parse(localStorage.getItem(WEIGHTS_CACHE) ?? 'null') as unknown;
    return Array.isArray(items) ? (items as BodyWeight[]) : undefined;
  } catch {
    return undefined;
  }
}

/** Garde la liste à jour sur le téléphone après une lecture ou une écriture réussie. */
export function rememberWeights(items: BodyWeight[]): BodyWeight[] {
  localStorage.setItem(WEIGHTS_CACHE, JSON.stringify(items));
  return items;
}

/** Plus récente d'abord, comme l'API (jour, puis ordre de saisie déjà donné par le serveur). */
export const sortWeights = (items: BodyWeight[]): BodyWeight[] => items.toSorted((a, b) => b.measuredOn.localeCompare(a.measuredOn));

/** Pesées du compte connecté ; hors ligne, la dernière liste lue. */
export function useWeights() {
  return useQuery({
    queryKey: WEIGHTS_KEY,
    queryFn: async () => rememberWeights((await apiGet<{ items: BodyWeight[] }>('/me/weights')).items),
    initialData: cachedWeights,
    initialDataUpdatedAt: 0,
  });
}

/** Jour local du téléphone, AAAA-MM-JJ (pas l'UTC : une pesée à 0 h 30 est du jour). */
export function today(now = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** « 24 déc. 2026 » */
export const formatJour = (day: string): string =>
  new Date(`${day}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });
