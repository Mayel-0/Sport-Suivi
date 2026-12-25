import type { DoneSet, Exercise, ExercisePage, ExerciseStats, Muscle, SavedWorkout, SetValues, SplitSlug, Suggestion, Workout, WorkoutPage } from '../api';
import { isBetter } from '../workout/records';
import type { LocalWorkout } from '../workout/store';

/**
 * Données hors ligne (GET /api/offline) et calculs faits sur le téléphone : recherche dans le
 * catalogue, séance terminée sans réseau comptée tout de suite. Fonctions pures, testées.
 */

export type SuggestionKey = 'auto' | SplitSlug;

/** Réponse de GET /api/offline. */
export interface OfflineData {
  muscleGroups: Muscle[];
  catalog: Exercise[];
  stats: Record<string, ExerciseStats>;
  recent: WorkoutPage;
  details: Workout[];
  saved: SavedWorkout[];
  suggestions: Partial<Record<SuggestionKey, Suggestion>>;
}

/** Séance terminée sur ce téléphone, pas encore vue dans un paquet du serveur. */
export interface PendingWorkout {
  workout: LocalWorkout;
  finishedAt: string;
}

/** Ce que le téléphone garde, rattaché à un compte. */
export interface OfflinePack {
  owner: string;
  /** Date (ms) du dernier paquet reçu ; 0 = jamais reçu (seulement des séances locales). */
  fetchedAt: number;
  data: OfflineData | null;
  pending: PendingWorkout[];
}

/** Séances récentes gardées (même valeur que le serveur, back/src/workouts/offline.ts). */
export const RECENT_MAX = 20;
const HISTORY_MAX = 20;
const HOUR_MS = 3_600_000;
const E1RM_MAX_REPS = 10;

// ─── Catalogue ───────────────────────────────────────────────────────────────

/** Comme back/src/catalog/search.ts : minuscules sans accents. */
export const normalizeSearch = (text: string): string =>
  text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim();

export interface LocalFilters {
  q: string;
  /** « chest » ou « lats,traps » : l'un de ces muscles en principal. */
  muscle: string;
  equipment?: string;
}

/**
 * Recherche du catalogue sur le téléphone, mêmes règles que GET /api/exercises : chaque mot dans le
 * nom français ou d'origine, muscle principal, matériel. L'ordre du serveur est gardé (le paquet est trié).
 */
export function searchCatalog(catalog: Exercise[], { q, muscle, equipment = '' }: LocalFilters): Exercise[] {
  const words = normalizeSearch(q).split(' ').filter(Boolean);
  const muscles = muscle ? muscle.split(',') : [];
  return catalog.filter((e) => {
    if (equipment && e.equipment !== equipment) return false;
    if (muscles.length && !e.primaryMuscles.some((m) => muscles.includes(m.slug))) return false;
    if (!words.length) return true;
    const text = normalizeSearch(`${e.name} ${e.originalName ?? ''}`);
    return words.every((w) => text.includes(w));
  });
}

/** Page `offset` de la recherche, comme l'API. */
export const pageOf = (items: Exercise[], offset: number, limit: number): ExercisePage => ({
  items: items.slice(offset, offset + limit),
  total: items.length,
});

// ─── Séances terminées sans réseau ──────────────────────────────────────────

const toValues = ({ weightKg, reps }: SetValues): SetValues => ({ weightKg, reps });
const counted = (workout: LocalWorkout) =>
  workout.exercises.map((e) => ({ exercise: e, sets: e.sets.filter((s) => !s.isWarmup) })).filter((x) => x.sets.length > 0);

function estimate({ weightKg, reps }: SetValues): number | null {
  if (weightKg === null || weightKg <= 0 || reps > E1RM_MAX_REPS) return null;
  return reps === 1 ? weightKg : Math.round(weightKg * (1 + reps / 30) * 10) / 10;
}

const emptyStats = (): ExerciseStats => ({ last: null, pr: null, e1rm: null, history: [] });

/** Stats d'une machine avec une séance de plus : dernière fois, PR, 1RM et historique recalculés. */
export function statsWith(stats: ExerciseStats | undefined, { workout }: PendingWorkout, exerciseId: number): ExerciseStats {
  const base = stats ?? emptyStats();
  const done = counted(workout).filter((x) => x.exercise.exerciseId === exerciseId);
  if (!done.length || base.history.some((h) => h.workoutId === workout.id)) return base;
  const kind = done[0].exercise.kind;
  const sets: DoneSet[] = done.flatMap((x) => x.sets.map((s) => (s.drops?.length ? { ...toValues(s), drops: s.drops.map(toValues) } : toValues(s))));
  const best = sets.reduce((a, b) => (isBetter(kind, b, a) ? b : a));
  const stamp = { workoutId: workout.id, date: workout.startedAt };
  const history = [{ ...stamp, sets, best: toValues(best) }, ...base.history]
    .toSorted((a, b) => b.date.localeCompare(a.date))
    .slice(0, HISTORY_MAX);
  const pr = !base.pr || isBetter(kind, best, base.pr) ? { ...toValues(best), ...stamp } : base.pr;
  let e1rm = base.e1rm;
  if (kind === 'weighted') {
    for (const s of sets) {
      const valueKg = estimate(s);
      if (valueKg !== null && (!e1rm || valueKg > e1rm.valueKg)) e1rm = { ...toValues(s), ...stamp, valueKg };
    }
  }
  const scheme = done[0].exercise.setScheme;
  return { ...base, last: history[0], pr, e1rm, history, ...(scheme !== undefined && { setScheme: scheme }) };
}

/** Groupe de la séance : celui de la proposition acceptée, sinon aucun (« Séance libre »). */
function splitOf(workout: LocalWorkout, suggestions: OfflineData['suggestions']): WorkoutPage['items'][number]['split'] {
  const split = Object.values(suggestions).find((s) => s?.split && s.split.name === workout.title)?.split;
  return split ? { slug: split.slug, name: split.name } : null;
}

/** Un PR d'avant la séance battu (la première fois sur une machine n'en est pas un). */
const beatsRecord = (workout: LocalWorkout) =>
  workout.exercises.some((e) => e.previous?.pr && e.sets.some((s) => !s.isWarmup && isBetter(e.kind, s, e.previous!.pr!)));

export function summaryOf({ workout, finishedAt }: PendingWorkout, suggestions: OfflineData['suggestions']): WorkoutPage['items'][number] {
  return {
    id: workout.id,
    startedAt: workout.startedAt,
    finishedAt,
    note: null,
    exerciseCount: workout.exercises.length,
    split: counted(workout).length ? splitOf(workout, suggestions) : null,
    hasPr: beatsRecord(workout),
  };
}

export function detailOf({ workout, finishedAt }: PendingWorkout): Workout {
  return {
    id: workout.id,
    startedAt: workout.startedAt,
    finishedAt,
    note: null,
    exercises: workout.exercises.map((e, position) => ({
      id: e.id,
      exerciseId: e.exerciseId,
      position,
      name: e.name,
      kind: e.kind,
      setScheme: e.setScheme ?? null,
      sets: e.sets.map((s, i) => ({ id: s.id, position: i, weightKg: s.weightKg, reps: s.reps, isWarmup: s.isWarmup, isValidated: true, ...(s.drops && { drops: s.drops }) })),
    })),
  };
}

/** Première page de l'historique avec les séances locales en tête (sans doublon). */
export function historyWith(page: WorkoutPage, pending: PendingWorkout[], suggestions: OfflineData['suggestions']): WorkoutPage {
  const known = new Set(page.items.map((w) => w.id));
  const added = pending.filter((p) => !known.has(p.workout.id)).map((p) => summaryOf(p, suggestions));
  if (!added.length) return page;
  const items = [...added, ...page.items].toSorted((a, b) => b.startedAt.localeCompare(a.startedAt));
  return { items, total: page.total + added.length };
}

/** Meilleure série de la dernière fois, pour la liste du catalogue. */
const lastBest = (stats: ExerciseStats | undefined) => (stats?.last ? toValues(stats.last.best) : null);

// ─── Proposition sans réseau ────────────────────────────────────────────────

const COMPLEMENT: Record<SplitSlug, SplitSlug> = { push: 'pull', pull: 'legs', legs: 'shoulders_abs', shoulders_abs: 'push' };

function restText(lastWorkedAt: string | null, now: number, restHours: number): string {
  if (!lastWorkedAt) return 'Pas encore travaillé';
  const hours = Math.max(0, (now - Date.parse(lastWorkedAt)) / HOUR_MS);
  if (hours < Math.max(restHours, 24)) return `Travaillé il y a ${Math.floor(hours)} h`;
  const days = Math.floor(hours / 24);
  return `Pas travaillé depuis ${days} jour${days > 1 ? 's' : ''}`;
}

/**
 * Proposition recalculée après des séances faites sans réseau, avec les règles du serveur
 * (back/src/workouts/suggestion.ts) appliquées aux groupes déjà reçus. Sans séance locale, celle du serveur.
 */
export function suggestionWith(data: OfflineData, pending: PendingWorkout[], now: number): Suggestion | undefined {
  const auto = data.suggestions.auto;
  if (!auto || !pending.length) return auto;
  const worked = new Map<string, string>();
  for (const p of pending) {
    const slug = summaryOf(p, data.suggestions).split?.slug;
    if (slug && (worked.get(slug) ?? '') < p.finishedAt) worked.set(slug, p.finishedAt);
  }
  if (!worked.size) return auto;
  const splits = auto.splits.map((s) => {
    const local = worked.get(s.slug);
    return local && (!s.lastWorkedAt || local > s.lastWorkedAt) ? { ...s, lastWorkedAt: local } : s;
  });
  const hoursSince = (s: (typeof splits)[number]) => (s.lastWorkedAt ? (now - Date.parse(s.lastWorkedAt)) / HOUR_MS : Infinity);
  const rested = splits.filter((s) => hoursSince(s) >= auto.restHours);
  const latest = [...pending].sort((a, b) => b.finishedAt.localeCompare(a.finishedAt))[0];
  const complement = (() => {
    const slug = summaryOf(latest, data.suggestions).split?.slug;
    return slug ? COMPLEMENT[slug] : null;
  })();
  let pick: (typeof splits)[number];
  let reason: string;
  let allRecent = false;
  if (!rested.length) {
    pick = [...splits].sort((a, b) => hoursSince(b) - hoursSince(a))[0];
    reason = `Tout a été travaillé il y a moins de ${auto.restHours} h. ${restText(pick.lastWorkedAt, now, auto.restHours)}, le plus reposé.`;
    allRecent = true;
  } else {
    const days = (s: (typeof splits)[number]) => Math.floor(hoursSince(s) / 24);
    const longest = Math.max(...rested.map(days));
    const tied = rested.filter((s) => days(s) === longest);
    pick = tied.find((s) => s.slug === complement) ?? tied[0];
    reason = restText(pick.lastWorkedAt, now, auto.restHours);
  }
  const base = data.suggestions[pick.slug];
  if (!base?.split) return auto;
  return { ...base, status: 'suggested', reason, allRecent, splits };
}

// ─── Vue : paquet du serveur + séances locales ──────────────────────────────

/** Données à afficher : le dernier paquet reçu, avec les séances terminées depuis sur le téléphone. */
export function viewOf(pack: OfflinePack, now = Date.now()): OfflineData | null {
  const { data, pending } = pack;
  if (!data || !pending.length) return data;
  const stats = { ...data.stats };
  const touched = new Set(pending.flatMap((p) => counted(p.workout).map((x) => x.exercise.exerciseId)));
  for (const id of touched) {
    stats[id] = pending.reduce<ExerciseStats | undefined>((s, p) => statsWith(s, p, id), data.stats[id])!;
    const exercise = data.catalog.find((e) => e.id === id);
    if (exercise && !stats[id].muscles) {
      stats[id] = { ...stats[id], muscles: { primary: exercise.primaryMuscles.map((m) => m.slug), secondary: exercise.secondaryMuscles.map((m) => m.slug) } };
    }
  }
  const knownDetails = new Set(data.details.map((d) => d.id));
  const suggestion = suggestionWith(data, pending, now);
  return {
    ...data,
    stats,
    catalog: data.catalog.map((e) => (touched.has(e.id) ? { ...e, last: lastBest(stats[e.id]) } : e)),
    recent: historyWith(data.recent, pending, data.suggestions),
    details: [...pending.filter((p) => !knownDetails.has(p.workout.id)).map(detailOf), ...data.details],
    suggestions: { ...data.suggestions, ...(suggestion && { auto: suggestion }) },
  };
}

/** Paquet reçu : les séances locales que le serveur connaît (terminées) ne sont plus à ajouter. */
export function withServerData(pack: OfflinePack, data: OfflineData, fetchedAt: number): OfflinePack {
  const finished = new Set(data.recent.items.filter((w) => w.finishedAt).map((w) => w.id));
  return { ...pack, data, fetchedAt, pending: pack.pending.filter((p) => !finished.has(p.workout.id)) };
}

/** Séance terminée sur le téléphone : comptée tout de suite. Rejouer ne l'ajoute pas deux fois. */
export function withPending(pack: OfflinePack, pending: PendingWorkout): OfflinePack {
  return { ...pack, pending: [...pack.pending.filter((p) => p.workout.id !== pending.workout.id), pending] };
}
