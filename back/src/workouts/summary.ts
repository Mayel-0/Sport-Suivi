import { and, asc, eq, inArray, isNotNull, lte } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import { exercises, sets, workoutExercises, workouts } from '../db/schema.js';
import { isBetter, type StatSet } from './stats.js';
import { doneExercises } from './suggestion-query.js';
import { workoutSplit } from './suggestion.js';

export interface WorkoutSummary {
  /** Groupe travaillé (type de la séance), null si aucun exercice classable n'a de série. */
  split: { slug: string; name: string } | null;
  /** Une série y bat le PR d'avant la séance (règles de stats.ts). */
  hasPr: boolean;
}

interface PageWorkout {
  id: string;
  startedAt: Date;
}

/**
 * Séances (déjà filtrées sur le compte) qui battent un PR. Comme le signal en séance, la toute
 * première fois sur un exercice n'est pas un PR : il n'y avait rien à battre. Une requête :
 * toutes les séries comptées des exercices de la page, jusqu'à la séance la plus récente.
 */
async function workoutsWithPr(db: Db, userId: string, page: PageWorkout[], exerciseIds: number[]): Promise<Set<string>> {
  const withPr = new Set<string>();
  if (!exerciseIds.length) return withPr;
  const latest = new Date(Math.max(...page.map((w) => w.startedAt.getTime())));
  const rows = await db
    .select({ exerciseId: workoutExercises.exerciseId, kind: exercises.kind, workoutId: workouts.id, weightKg: sets.weightKg, reps: sets.reps })
    .from(sets)
    .innerJoin(workoutExercises, eq(workoutExercises.id, sets.workoutExerciseId))
    .innerJoin(workouts, eq(workouts.id, workoutExercises.workoutId))
    .innerJoin(exercises, eq(exercises.id, workoutExercises.exerciseId))
    .where(
      and(
        eq(workouts.userId, userId),
        inArray(workoutExercises.exerciseId, exerciseIds),
        isNotNull(workouts.finishedAt),
        lte(workouts.startedAt, latest),
        eq(sets.isValidated, true),
        eq(sets.isWarmup, false),
      ),
    )
    .orderBy(asc(workoutExercises.exerciseId), asc(workouts.startedAt), asc(workouts.id));

  const inPage = new Set(page.map((w) => w.id));
  // Par exercice, dans l'ordre des séances : record d'avant la séance lue, et meilleur jusqu'ici.
  let exerciseId: number | null = null;
  let workoutId: string | null = null;
  let before: StatSet | null = null;
  let best: StatSet | null = null;
  for (const row of rows) {
    if (row.exerciseId !== exerciseId) {
      before = null;
      best = null;
    } else if (row.workoutId !== workoutId) {
      before = best;
    }
    exerciseId = row.exerciseId;
    workoutId = row.workoutId;
    if (before && inPage.has(row.workoutId) && isBetter(row.kind, row, before)) withPr.add(row.workoutId);
    if (!best || isBetter(row.kind, row, best)) best = row;
  }
  return withPr;
}

/** Groupe travaillé et PR battu pour une page d'historique : trois requêtes, pas de N+1. */
export async function summarizeWorkouts(db: Db, userId: string, page: PageWorkout[]): Promise<Map<string, WorkoutSummary>> {
  const done = await doneExercises(db, page.map((w) => w.id));
  const exerciseIds = [...new Set([...done.values()].flat().map((e) => e.exerciseId))];
  const withPr = await workoutsWithPr(db, userId, page, exerciseIds);
  return new Map(
    page.map((w) => {
      const split = workoutSplit({ finishedAt: w.startedAt, exercises: done.get(w.id) ?? [] });
      return [w.id, { split: split && { slug: split.slug, name: split.name }, hasPr: withPr.has(w.id) }];
    }),
  );
}
