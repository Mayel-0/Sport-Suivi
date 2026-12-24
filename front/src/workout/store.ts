import { createStore, get, set, update } from 'idb-keyval';
import type { ExerciseKind, ExerciseStats, PictoId, SavedWorkout, SetScheme, SetValues, Suggestion } from '../api';

/**
 * Données locales du téléphone (IndexedDB) : la séance en cours et la file des envois.
 * Tout tient dans un seul enregistrement, écrit d'un bloc : une action enregistre la séance et
 * son envoi ensemble, donc fermer l'app au mauvais moment ne laisse rien à moitié.
 * L'écran se met à jour après l'écriture : ce qui est affiché est déjà enregistré.
 */

export interface LocalSet {
  id: string;
  weightKg: number | null;
  reps: number;
  isWarmup: boolean;
  /** Baisses sans repos (drop set), après le 1er palier. Absent : aucune (séances d'avant). */
  drops?: SetValues[];
}

export interface LocalExercise {
  id: string;
  exerciseId: number;
  name: string;
  kind: ExerciseKind;
  /** Pictogramme de la machine (null = repli neutre). */
  picto?: PictoId | null;
  sets: LocalSet[];
  /** Dernière fois et PR au moment de la séance ; undefined tant que pas chargés (hors ligne). */
  previous?: ExerciseStats;
  /**
   * Type de séries de cette machine dans la séance. undefined : pas encore décidé (le dernier choix,
   * reçu avec la dernière fois, est alors repris) ; null : rien choisi.
   */
  setScheme?: SetScheme | null;
  /** Séance refaite (Mes séances) : la cible choisie (Plus, Pareil, Moins) et ce qui change. */
  target?: SetValues & { change: string };
}

export interface LocalWorkout {
  id: string;
  startedAt: string;
  /** Groupe de la séance proposée (« Dos / biceps ») ; absent pour une séance libre. */
  title?: string;
  /** Muscles de ce groupe : le corps de l'accueil les colore pendant la pause. */
  muscles?: string[];
  /** Refaite depuis Mes séances : pas de « Garder » à la fin, elle y est déjà. */
  savedWorkoutId?: string;
  exercises: LocalExercise[];
}

/** Requête API à rejouer telle quelle quand le réseau revient. */
export interface Op {
  id: string;
  method: 'POST' | 'PATCH' | 'DELETE';
  path: string;
  body?: unknown;
}

export interface LocalState {
  /** Compte à qui appartiennent ces données. */
  owner: string | null;
  active: LocalWorkout | null;
  outbox: Op[];
  /**
   * Refus du serveur (4xx) : la file s'arrête sur cet envoi et garde tout, jusqu'à ce que
   * l'utilisateur relance. Jamais de série supprimée à cause d'un refus.
   */
  blocked: string | null;
  /** Dernière proposition de séance reçue : affichée sans réseau, effacée avec le reste. */
  suggestion?: Suggestion;
  /** Nombre de machines choisi sur l'accueil (3 à 6, 6 = « 6+ ») : le dernier choix est retenu. */
  machineCount?: number;
  /** Onglet de départ choisi sur l'accueil (Proposée, Perso, Mes séances) : retenu. */
  departMode?: 'proposee' | 'perso' | 'mes';
  /**
   * Mes séances, telles que le téléphone les connaît : dernière liste reçue, plus les changements
   * faits depuis (en file d'envoi). Affichées sans réseau, effacées avec le reste.
   */
  saved?: SavedWorkout[];
  /**
   * Dernière séance terminée sur ce téléphone, telle quelle (séries, dernière fois, muscles) : le bilan
   * s'affiche sans réseau. savedId : séance gardée dans Mes séances depuis la fin ou le bilan.
   */
  bilan?: { workout: LocalWorkout; finishedAt: string; savedId?: string };
}

const KEY = 'state';
const idb = createStore('sport-suivi', 'local');
export const emptyState = (owner: string | null = null): LocalState => ({ owner, active: null, outbox: [], blocked: null });

let snapshot: LocalState | undefined;
let loading: Promise<LocalState> | undefined;
const listeners = new Set<() => void>();
// Une écriture à la fois : deux gestes rapides ne s'écrasent pas.
let queue: Promise<unknown> = Promise.resolve();

function publish(state: LocalState) {
  snapshot = state;
  for (const listener of listeners) listener();
}

export function loadState(): Promise<LocalState> {
  loading ??= get<LocalState>(KEY, idb).then((state) => {
    if (!snapshot) publish(state ?? emptyState());
    return snapshot!;
  });
  return loading;
}

/** État lu dans IndexedDB ; undefined avant la première lecture. */
export const getSnapshot = () => snapshot;

export function subscribe(listener: () => void) {
  listeners.add(listener);
  void loadState();
  return () => listeners.delete(listener);
}

/** Applique `change` à l'état enregistré, l'écrit, puis met l'écran à jour. */
export function transact(change: (state: LocalState) => LocalState): Promise<LocalState> {
  const run = queue.then(async () => {
    let next = emptyState();
    await update<LocalState>(KEY, (stored) => (next = change(stored ?? emptyState())), idb);
    publish(next);
    return next;
  });
  queue = run.catch(() => undefined);
  return run;
}

/** Efface toutes les données locales (déconnexion, autre compte). */
export function clearState(owner: string | null = null): Promise<LocalState> {
  const run = queue.then(async () => {
    const next = emptyState(owner);
    await set(KEY, next, idb);
    publish(next);
    return next;
  });
  queue = run.catch(() => undefined);
  return run;
}

/** Lecture à jour, après les écritures en attente. */
export function readState(): Promise<LocalState> {
  const run = queue.then(async () => (await get<LocalState>(KEY, idb)) ?? emptyState());
  queue = run.catch(() => undefined);
  return run;
}
