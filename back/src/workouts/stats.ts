/**
 * Règles PR (section 5 du contexte). Fonctions pures : le PR est toujours recalculé depuis les
 * séries, donc juste après une correction ou une suppression.
 * Le front a une copie de `isBetter` (front/src/workout/records.ts) pour signaler un PR hors ligne.
 */

/** Au-delà, l'estimation du 1RM est trop imprécise : on ne l'affiche pas (R11, Reynolds-2006, validé par Maël). */
export const E1RM_MAX_REPS = 10;

export type ExerciseKind = 'weighted' | 'bodyweight';

export interface StatSet {
  weightKg: number | null;
  reps: number;
}

/** Série telle que faite : 1er palier, puis baisses sans repos (drop set), affichées seulement. */
export interface DoneSet extends StatSet {
  drops?: StatSet[];
}

/** Série comptée : validée, hors échauffement, dans une séance terminée. Seul le 1er palier compte (R10). */
export interface StatRow extends DoneSet {
  workoutId: string;
  startedAt: Date;
}

export interface BestSet extends StatSet {
  workoutId: string;
  date: Date;
}

export interface E1rm extends BestSet {
  valueKg: number;
}

export interface WorkoutPerformance {
  workoutId: string;
  date: Date;
  sets: DoneSet[];
  best: StatSet;
}

export interface ExerciseStats {
  /** Dernière séance terminée où l'exercice a été fait. */
  last: WorkoutPerformance | null;
  /** Le plus lourd (charge, ou lest au poids du corps), à poids égal le plus de répétitions. */
  pr: BestSet | null;
  /** 1RM estimé (Epley), charge seulement, séries de 1 à 10 répétitions. */
  e1rm: E1rm | null;
  /** Séances les plus récentes d'abord. */
  history: WorkoutPerformance[];
}

/** Epley : poids × (1 + reps / 30) ; 1 répétition = le poids lui-même. */
export function estimateOneRepMax({ weightKg, reps }: StatSet): number | null {
  if (weightKg === null || weightKg <= 0 || reps > E1RM_MAX_REPS) return null;
  if (reps === 1) return weightKg;
  return Math.round(weightKg * (1 + reps / 30) * 10) / 10;
}

/**
 * `a` bat-il `b` ? Même règle pour les deux types : charge (ou lest au poids du corps) la plus
 * lourde, puis le plus de répétitions. Sans lest (null), seules les répétitions comptent.
 * `kind` reste dans la signature : les appelants n'ont pas à savoir que les règles se rejoignent.
 */
export function isBetter(_kind: ExerciseKind, a: StatSet, b: StatSet): boolean {
  const wa = a.weightKg ?? 0;
  const wb = b.weightKg ?? 0;
  return wa > wb || (wa === wb && a.reps > b.reps);
}

function bestOf<T extends StatSet>(kind: ExerciseKind, sets: T[]): T {
  return sets.reduce((best, s) => (isBetter(kind, s, best) ? s : best));
}

const toSet = ({ weightKg, reps }: StatSet): StatSet => ({ weightKg, reps });

/** `rows` : dans l'ordre de la séance (position de l'exercice puis de la série). */
export function computeStats(kind: ExerciseKind, rows: StatRow[], historyLimit: number): ExerciseStats {
  if (!rows.length) return { last: null, pr: null, e1rm: null, history: [] };

  const record = (r: StatRow): BestSet => ({ ...toSet(r), workoutId: r.workoutId, date: r.startedAt });
  const prRow = bestOf(kind, rows);

  let e1rm: E1rm | null = null;
  if (kind === 'weighted') {
    for (const r of rows) {
      const valueKg = estimateOneRepMax(r);
      if (valueKg !== null && (!e1rm || valueKg > e1rm.valueKg)) e1rm = { ...record(r), valueKg };
    }
  }

  const byWorkout = new Map<string, StatRow[]>();
  for (const r of rows) byWorkout.set(r.workoutId, [...(byWorkout.get(r.workoutId) ?? []), r]);
  const history = [...byWorkout.values()]
    .map((sets): WorkoutPerformance => ({
      workoutId: sets[0].workoutId,
      date: sets[0].startedAt,
      sets: sets.map((r) => (r.drops?.length ? { ...toSet(r), drops: r.drops.map(toSet) } : toSet(r))),
      best: toSet(bestOf(kind, sets)),
    }))
    .toSorted((a, b) => b.date.getTime() - a.date.getTime());

  return { last: history[0], pr: record(prRow), e1rm, history: history.slice(0, historyLimit) };
}
