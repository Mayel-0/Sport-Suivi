import type { MuscleSlug, PortionSlug } from '../catalog/reference.js';
import { REST_HOURS_DEFAULT } from '../db/schema.js';

/**
 * Proposition de la prochaine séance (section 5 du contexte), sans IA : des règles simples,
 * appliquées dans l'ordre, et une raison lisible.
 *
 * 1. Écarter les groupes travaillés il y a moins de `restHours` (48 h par défaut).
 * 2. Parmi les autres, prendre celui qui attend depuis le plus de jours.
 * 3. À égalité, préférer le complément de la dernière séance, puis l'ordre de SPLITS.
 * 4. Tout travaillé il y a moins de 48 h : le dire et proposer le plus reposé.
 * 5. Sans historique : l'utilisateur choisit.
 *
 * Un exercice compte pour un groupe par ses muscles principaux, et seulement s'il a au moins
 * une série validée hors échauffement (le chargement en base s'en charge).
 */

export const SPLITS = [
  { slug: 'push', name: 'Pecs / triceps', muscles: ['chest', 'triceps'] },
  { slug: 'pull', name: 'Dos / biceps', muscles: ['lats', 'traps', 'lower_back', 'biceps', 'forearms'] },
  { slug: 'legs', name: 'Jambes', muscles: ['quads', 'hamstrings', 'glutes', 'calves', 'adductors', 'abductors'] },
  { slug: 'shoulders_abs', name: 'Épaules / abdos', muscles: ['shoulders', 'abs'] },
] as const satisfies readonly { slug: string; name: string; muscles: readonly MuscleSlug[] }[];

export type SplitSlug = (typeof SPLITS)[number]['slug'];
export type Split = (typeof SPLITS)[number];
export const SPLIT_SLUGS = SPLITS.map((s) => s.slug) as [SplitSlug, ...SplitSlug[]];

const COMPLEMENT: Record<SplitSlug, SplitSlug> = { push: 'pull', pull: 'legs', legs: 'shoulders_abs', shoulders_abs: 'push' };

/**
 * Machines proposées au plus. L'utilisateur choisit 3, 4, 5 ou 6+ sur l'accueil (R9 du guide) :
 * le serveur en propose toujours jusqu'à 6, dans l'ordre, et l'écran garde les n premières.
 * 6+ = 6, la suite s'ajoute pendant la séance.
 */
export const MAX_EXERCISES = 6;
const HOUR_MS = 3_600_000;
const HOURS_PER_DAY = 24;

export interface PastExercise {
  exerciseId: number;
  name: string;
  kind: 'weighted' | 'bodyweight';
  primaryMuscles: MuscleSlug[];
  /** Faisceaux principaux (épaule avant…) : la proposition les varie. Vide si non revu. */
  portions?: PortionSlug[];
}
/** Séance terminée ; la plus récente en premier. */
export interface PastWorkout {
  finishedAt: Date;
  exercises: PastExercise[];
}
export interface SuggestedExercise {
  id: number;
  name: string;
  kind: 'weighted' | 'bodyweight';
  /** Déjà fait par l'utilisateur (sinon pris dans le catalogue). */
  alreadyDone: boolean;
}
export interface SplitRest {
  slug: SplitSlug;
  name: string;
  lastWorkedAt: Date | null;
}

export type SplitChoice =
  | { status: 'choose'; reason: string; splits: SplitRest[] }
  | { status: 'suggested'; split: Split; reason: string; allRecent: boolean; splits: SplitRest[] };

const splitOf = (slug: SplitSlug) => SPLITS.find((s) => s.slug === slug)!;
const trains = (split: Split, exercise: PastExercise) =>
  exercise.primaryMuscles.some((m) => (split.muscles as readonly MuscleSlug[]).includes(m));

/** Type d'une séance : le groupe qui y a le plus d'exercices (à égalité, celui du premier). */
export function workoutSplit(workout: PastWorkout): Split | null {
  let best: Split | null = null;
  let bestCount = 0;
  for (const exercise of workout.exercises) {
    for (const split of SPLITS) {
      if (!trains(split, exercise)) continue;
      const count = workout.exercises.filter((e) => trains(split, e)).length;
      if (count > bestCount) [best, bestCount] = [split, count];
    }
  }
  return best;
}

function lastWorked(history: PastWorkout[]): SplitRest[] {
  return SPLITS.map((split) => ({
    slug: split.slug,
    name: split.name,
    lastWorkedAt: history.find((w) => w.exercises.some((e) => trains(split, e)))?.finishedAt ?? null,
  }));
}

const hoursSince = (date: Date, now: Date) => Math.max(0, (now.getTime() - date.getTime()) / HOUR_MS);

/** « pas travaillé depuis 6 jours », « travaillé il y a 20 h », « pas encore travaillé ». */
export function restText(lastWorkedAt: Date | null, now: Date, restHours: number): string {
  if (!lastWorkedAt) return 'pas encore travaillé';
  const hours = hoursSince(lastWorkedAt, now);
  if (hours < Math.max(restHours, HOURS_PER_DAY)) return `travaillé il y a ${Math.floor(hours)} h`;
  const days = Math.floor(hours / HOURS_PER_DAY);
  return `pas travaillé depuis ${days} jour${days > 1 ? 's' : ''}`;
}

/** Jours de repos ; un groupe jamais travaillé attend depuis toujours. */
const restDays = (rest: SplitRest, now: Date) =>
  rest.lastWorkedAt ? Math.floor(hoursSince(rest.lastWorkedAt, now) / HOURS_PER_DAY) : Infinity;

export function chooseSplit(history: PastWorkout[], now: Date, restHours = REST_HOURS_DEFAULT, chosen?: SplitSlug): SplitChoice {
  const splits = lastWorked(history);
  // Le groupe est déjà le titre de l'accueil : la raison ne le répète pas.
  const describe = (rest: SplitRest) => {
    const text = restText(rest.lastWorkedAt, now, restHours);
    return text.charAt(0).toUpperCase() + text.slice(1);
  };

  if (chosen) {
    const rest = splits.find((s) => s.slug === chosen)!;
    return { status: 'suggested', split: splitOf(chosen), reason: `Ton choix. ${describe(rest)}`, allRecent: false, splits };
  }
  if (splits.every((s) => !s.lastWorkedAt)) {
    return { status: 'choose', reason: 'Première séance\u00a0: choisis le groupe à travailler.', splits };
  }

  const rested = splits.filter((s) => !s.lastWorkedAt || hoursSince(s.lastWorkedAt, now) >= restHours);
  if (!rested.length) {
    const mostRested = [...splits].sort((a, b) => a.lastWorkedAt!.getTime() - b.lastWorkedAt!.getTime())[0];
    return {
      status: 'suggested',
      split: splitOf(mostRested.slug),
      reason: `Tout a été travaillé il y a moins de ${restHours} h. ${describe(mostRested)}, le plus reposé.`,
      allRecent: true,
      splits,
    };
  }

  const lastType = workoutSplit(history[0]);
  const complement = lastType ? COMPLEMENT[lastType.slug] : null;
  const longest = Math.max(...rested.map((s) => restDays(s, now)));
  const tied = rested.filter((s) => restDays(s, now) === longest);
  const pick = tied.find((s) => s.slug === complement) ?? tied[0];
  return { status: 'suggested', split: splitOf(pick.slug), reason: describe(pick), allRecent: false, splits };
}

/**
 * Exercices proposés : d'abord ceux que l'utilisateur fait déjà pour ce groupe (les plus
 * fréquents, puis les plus récents), jusqu'à MAX_EXERCISES ; complétés par le catalogue jusqu'à
 * MAX_EXERCISES, en alternant les muscles du groupe et en prenant d'abord un exercice qui
 * travaille un faisceau pas encore couvert (épaule arrière après un développé…). `catalog` :
 * candidats par muscle, dans l'ordre du catalogue.
 */
export function chooseExercises(
  split: Split,
  history: PastWorkout[],
  catalog: Partial<Record<MuscleSlug, PastExercise[]>>,
): SuggestedExercise[] {
  const done = new Map<number, { exercise: PastExercise; count: number; rank: number }>();
  history.forEach((workout, rank) => {
    for (const exercise of workout.exercises) {
      if (!trains(split, exercise)) continue;
      const seen = done.get(exercise.exerciseId);
      if (seen) seen.count += 1;
      else done.set(exercise.exerciseId, { exercise, count: 1, rank });
    }
  });
  const kept = [...done.values()].sort((a, b) => b.count - a.count || a.rank - b.rank).slice(0, MAX_EXERCISES);
  const picked: SuggestedExercise[] = kept.map(({ exercise }) => ({ id: exercise.exerciseId, name: exercise.name, kind: exercise.kind, alreadyDone: true }));
  const covered = new Set(kept.flatMap(({ exercise }) => exercise.portions ?? []));

  const queues = split.muscles.map((m) => (catalog[m] ?? []).filter((c) => !picked.some((p) => p.id === c.exerciseId)));
  while (picked.length < MAX_EXERCISES && queues.some((q) => q.length)) {
    for (const queue of queues) {
      if (picked.length >= MAX_EXERCISES) break;
      const fresh = queue.findIndex((c) => (c.portions ?? []).some((p) => !covered.has(p)));
      const next = queue[fresh === -1 ? 0 : fresh];
      if (!next) continue;
      picked.push({ id: next.exerciseId, name: next.name, kind: next.kind, alreadyDone: false });
      for (const p of next.portions ?? []) covered.add(p);
      // Un exercice peut être candidat pour plusieurs muscles du groupe : retiré de toutes les files.
      for (const [j, q] of queues.entries()) queues[j] = q.filter((c) => c.exerciseId !== next.exerciseId);
    }
  }
  return picked;
}
