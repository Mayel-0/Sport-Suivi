import { MUSCLE_GROUPS, PORTIONS, type MuscleSlug, type PortionSlug } from '../catalog/reference.js';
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
  /** Raison courte du choix : « Faite 3 fois · Épaule arrière ». */
  why: string;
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

/** Muscles du groupe que travaille un exercice (en principal). */
const musclesIn = (split: Split, e: PastExercise) => e.primaryMuscles.filter((m) => (split.muscles as readonly MuscleSlug[]).includes(m));
const UNIT_NAMES = new Map<string, string>([...MUSCLE_GROUPS, ...PORTIONS].map((u) => [u.slug, u.name]));

/**
 * Exercices proposés, jusqu'à MAX_EXERCISES, dans un ordre où chaque début de liste est équilibré
 * (l'accueil garde les n premiers). À chaque place, le candidat qui apporte le plus :
 * 1. un muscle du groupe pas encore travaillé (abdos dans « Épaules / abdos ») ;
 * 2. sinon un faisceau pas encore couvert (épaule arrière après un développé) ;
 * 3. sinon rien de neuf.
 * À apport égal : d'abord ce que l'utilisateur fait déjà (le plus fréquent, puis le plus récent), puis le
 * catalogue en alternant les muscles du groupe. Les faisceaux viennent du ticket 11 (exercise_portions) ;
 * le guide (section 5) s'en sert pour varier les exercices, sans nombre de séries par faisceau.
 * Chaque choix porte une raison courte. `catalog` : candidats par muscle, dans l'ordre du catalogue.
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
  let pool = [...done.values()].sort((a, b) => b.count - a.count || a.rank - b.rank);
  let queues = split.muscles.map((m) => (catalog[m] ?? []).filter((c) => !done.has(c.exerciseId)));
  const muscles = new Set<MuscleSlug>();
  const portions = new Set<PortionSlug>();
  const picked: SuggestedExercise[] = [];

  /** Ce que l'exercice apporte de neuf : un muscle (2), un faisceau (1), rien (0), et son nom. */
  const gain = (e: PastExercise): [number, string | null] => {
    const muscle = musclesIn(split, e).find((m) => !muscles.has(m));
    if (muscle) return [2, UNIT_NAMES.get(e.portions?.[0] ?? muscle) ?? null];
    const portion = (e.portions ?? []).find((p) => !portions.has(p));
    return portion ? [1, UNIT_NAMES.get(portion) ?? null] : [0, null];
  };

  const take = (exercise: PastExercise, count: number | null) => {
    const [, fresh] = gain(exercise);
    const why = [count ? `Faite ${count} fois` : null, fresh].filter(Boolean).join(' · ');
    picked.push({ id: exercise.exerciseId, name: exercise.name, kind: exercise.kind, alreadyDone: count !== null, why: why || 'Pour compléter' });
    for (const m of musclesIn(split, exercise)) muscles.add(m);
    for (const p of exercise.portions ?? []) portions.add(p);
    pool = pool.filter((d) => d.exercise.exerciseId !== exercise.exerciseId);
    // Un exercice peut être candidat pour plusieurs muscles du groupe : retiré de toutes les files.
    queues = queues.map((q) => q.filter((c) => c.exerciseId !== exercise.exerciseId));
  };

  let turn = 0; // muscle dont c'est le tour dans le catalogue, quand rien n'apporte de neuf
  while (picked.length < MAX_EXERCISES) {
    const best = [2, 1].find((level) => pool.some((d) => gain(d.exercise)[0] === level) || queues.some((q) => q.some((c) => gain(c)[0] === level)));
    if (best !== undefined) {
      const fromDone = pool.find((d) => gain(d.exercise)[0] === best);
      if (fromDone) take(fromDone.exercise, fromDone.count);
      else take(queues.flat().find((c) => gain(c)[0] === best)!, null);
      continue;
    }
    if (pool.length) {
      take(pool[0].exercise, pool[0].count);
      continue;
    }
    const queue = [...queues.keys()].map((k) => (turn + k) % queues.length).find((k) => queues[k].length);
    if (queue === undefined) break;
    take(queues[queue][0], null);
    turn = queue + 1;
  }
  return picked;
}
