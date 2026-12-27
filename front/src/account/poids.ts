import { useQuery } from '@tanstack/react-query';
import { apiGet, type BodyWeight } from '../api';

export const WEIGHTS_KEY = ['me', 'weights'] as const;
/** Dernière liste lue : la page Poids se lit hors ligne. Effacée à la déconnexion (forgetAccount). */
export const WEIGHTS_CACHE = 'sport-suivi:poids';
/** Compte gardé sur le téléphone (auth.ts) : sans lui, rien du compte n'est écrit. */
export const ME_CACHE = 'sport-suivi:me';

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
  // Réponse arrivée après la déconnexion (ou un 401) : les pesées ne reviennent pas sur le téléphone.
  if (localStorage.getItem(ME_CACHE)) localStorage.setItem(WEIGHTS_CACHE, JSON.stringify(items));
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

const JOUR_MS = 86_400_000;
const jourEnMs = (day: string) => Date.parse(`${day}T00:00:00Z`);

/**
 * Points de la courbe (de la plus ancienne pesée à la plus récente) dans une boîte largeur × hauteur.
 * L'abscisse suit la date : 1er, 10 et 24 décembre ne sont pas à égale distance. Toutes du même jour :
 * intervalles égaux. Ordonnée : plus lourd en haut, au moins 1 kg d'écart pour ne pas grossir un bruit.
 */
export function pointsCourbe(items: BodyWeight[], { largeur, hauteur, marge }: { largeur: number; hauteur: number; marge: number }): [number, number][] {
  // Liste de l'API (plus récente d'abord) : retournée, puis triée par jour, l'ordre de saisie d'un même jour reste.
  const points = items.toReversed().toSorted((a, b) => a.measuredOn.localeCompare(b.measuredOn));
  const kgs = points.map((p) => p.weightKg);
  const max = Math.max(...kgs);
  const ecartKg = Math.max(max - Math.min(...kgs), 1);
  const debut = jourEnMs(points[0].measuredOn);
  const duree = (jourEnMs(points.at(-1)!.measuredOn) - debut) / JOUR_MS;
  const [l, h] = [largeur - 2 * marge, hauteur - 2 * marge];
  const arrondi = (n: number) => Math.round(n * 10) / 10;
  return points.map((p, i) => {
    const part = duree > 0 ? (jourEnMs(p.measuredOn) - debut) / JOUR_MS / duree : points.length > 1 ? i / (points.length - 1) : 0;
    return [arrondi(marge + part * l), arrondi(marge + ((max - p.weightKg) * h) / ecartKg)];
  });
}
