import { createStore, del, get, set } from 'idb-keyval';
import { useSyncExternalStore } from 'react';
import { apiGet, type ExerciseStats, type Suggestion, type WorkoutPage } from '../api';
import { historyWith, statsWith, suggestionWith, viewOf, withPending, withServerData, type OfflineData, type OfflinePack, type PendingWorkout } from './local';

/**
 * Paquet hors ligne sur le téléphone (IndexedDB, à part de la séance en cours) : lu au démarrage
 * avant le premier écran, rafraîchi en arrière-plan quand le réseau est là. Toujours rattaché à un
 * compte : celui d'un autre n'est jamais lu, il est effacé.
 */

const KEY = 'pack';
const idb = createStore('sport-suivi-hors-ligne', 'paquet');
/** Pas deux paquets à moins d'une minute (retour dans l'app, réseau qui clignote). */
const REFRESH_MIN_MS = 60_000;

export interface PackStatus {
  /** Date (ms) du dernier paquet reçu ; 0 = jamais. */
  fetchedAt: number;
  /** Le téléphone n'a plus de place : le paquet reste en mémoire, la séance passe avant. */
  quotaFull: boolean;
  /** Dernier rafraîchissement raté (réseau, serveur). */
  failed: boolean;
  refreshing: boolean;
}

let pack: OfflinePack | null = null;
let view: OfflineData | null = null;
let status: PackStatus = { fetchedAt: 0, quotaFull: false, failed: false, refreshing: false };
let refreshing: Promise<void> | null = null;
const listeners = new Set<() => void>();

function publish(next: OfflinePack | null, changes: Partial<PackStatus> = {}) {
  pack = next;
  view = next ? viewOf(next) : null;
  status = { ...status, fetchedAt: next?.fetchedAt ?? 0, ...changes };
  for (const listener of listeners) listener();
}

const isQuotaError = (err: unknown) => err instanceof DOMException && (err.name === 'QuotaExceededError' || err.code === 22);

/**
 * Écrit le paquet. Plus de place : l'ancien paquet est retiré (la séance en cours et la file d'envoi,
 * dans une autre base, gardent la place), on garde au moins les séances locales, le reste vit en mémoire.
 */
async function save(next: OfflinePack): Promise<void> {
  try {
    await set(KEY, next, idb);
    if (status.quotaFull) publish(pack, { quotaFull: false });
  } catch (err) {
    if (!isQuotaError(err)) throw err;
    await del(KEY, idb).catch(() => undefined);
    await set(KEY, { ...next, data: null, fetchedAt: 0 }, idb).catch(() => undefined);
    publish(pack, { quotaFull: true });
  }
}

/** Lit le paquet du compte `owner` (dernier compte connu). Celui d'un autre compte est effacé. */
export async function loadPack(owner: string | undefined): Promise<void> {
  try {
    const stored = await get<OfflinePack>(KEY, idb);
    if (stored && stored.owner === owner) return publish(stored);
    if (stored) await del(KEY, idb);
  } catch {
    // IndexedDB illisible (navigation privée…) : l'app marche, sans paquet.
  }
  publish(null);
}

/** Session vérifiée pour `owner` : un paquet d'un autre compte disparaît, de la mémoire comme du disque. */
export async function adoptPackOwner(owner: string): Promise<void> {
  if (pack?.owner === owner) return;
  publish({ owner, fetchedAt: 0, data: null, pending: [] });
  await del(KEY, idb).catch(() => undefined);
}

/** Déconnexion, session perdue, compte supprimé : plus rien du compte. */
export async function clearPack(): Promise<void> {
  publish(null, { failed: false, quotaFull: false });
  await del(KEY, idb).catch(() => undefined);
}

/**
 * Nouveau paquet du serveur, en arrière-plan. `force` : après un changement fait en ligne
 * (machine créée, cran réglé, séance supprimée). Sans compte ou sans réseau : rien.
 */
export function refreshPack({ force = false } = {}): Promise<void> {
  if (!pack) return Promise.resolve();
  if (refreshing) return refreshing;
  if (!force && Date.now() - pack.fetchedAt < REFRESH_MIN_MS) return Promise.resolve();
  const owner = pack.owner;
  publish(pack, { refreshing: true });
  refreshing = apiGet<OfflineData>('/offline')
    .then(async (data) => {
      if (!Array.isArray(data?.catalog) || !data.recent) throw new Error('Paquet inattendu');
      if (pack?.owner !== owner) return; // compte changé pendant le chargement
      const next = withServerData(pack, data, Date.now());
      publish(next, { failed: false });
      await save(next);
    })
    .catch(() => publish(pack, { failed: true }))
    .finally(() => {
      refreshing = null;
      publish(pack, { refreshing: false });
    });
  return refreshing;
}

/** Séance terminée sur le téléphone : dernière fois, PR, historique et proposition la comptent tout de suite. */
export async function addPendingWorkout(pending: PendingWorkout): Promise<void> {
  if (!pack) return;
  const next = withPending(pack, pending);
  publish(next);
  await save(next);
}

// ─── Lecture ────────────────────────────────────────────────────────────────

/** Données hors ligne à afficher (paquet + séances locales), null sans paquet. */
export const offlineView = (): OfflineData | null => view;
export const packUpdatedAt = (): number => pack?.fetchedAt ?? 0;
const pendingWorkouts = () => pack?.pending ?? [];

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
export const usePackStatus = (): PackStatus => useSyncExternalStore(subscribe, () => status, () => status);

/** Réponse du serveur, avec les séances terminées sur le téléphone pas encore envoyées. */
export const statsWithLocal = (id: number, stats: ExerciseStats): ExerciseStats =>
  pendingWorkouts().reduce((s, p) => statsWith(s, p, id), stats);

export const historyWithLocal = (page: WorkoutPage): WorkoutPage =>
  historyWith(page, pendingWorkouts(), view?.suggestions ?? {});

export function suggestionWithLocal(suggestion: Suggestion): Suggestion {
  const pending = pendingWorkouts();
  if (!view || !pending.length) return suggestion;
  return suggestionWith({ ...view, suggestions: { ...view.suggestions, auto: suggestion } }, pending, Date.now()) ?? suggestion;
}

/** Séance terminée sur le téléphone : son détail est déjà là, sans réseau. */
export const localDetail = (id: string | undefined) => (id ? view?.details.find((d) => d.id === id) : undefined);
export const isLocalOnly = (id: string | undefined) => pendingWorkouts().some((p) => p.workout.id === id);

/** Pour les tests. */
export const resetPackForTests = () => {
  refreshing = null;
  status = { fetchedAt: 0, quotaFull: false, failed: false, refreshing: false };
  publish(null);
};
