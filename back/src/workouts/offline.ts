import { and, asc, desc, eq, isNotNull } from 'drizzle-orm';
import { listExercises, listMuscleGroups, type ExerciseListItem } from '../catalog/exercises.js';
import type { Db } from '../db/client.js';
import { exercises, sets, workoutExercises, workouts } from '../db/schema.js';
import { incrementsOf } from './increments.js';
import { listSavedWorkouts, stepsOf } from './saved.js';
import { computeStats, type ExerciseStats } from './stats.js';
import { SPLIT_SLUGS } from './suggestion.js';
import { workoutSuggestion, type Suggestion } from './suggestion-query.js';
import { getWorkout, listWorkouts, type SetScheme } from './workouts.js';

/**
 * Paquet hors ligne (GET /api/offline) : tout ce que le téléphone garde pour marcher en salle sans
 * réseau, en une requête. Toujours filtré sur le compte connecté.
 */

/** Plus que le catalogue entier (741) et les machines perso : une seule « page ». */
const CATALOG_ALL = 100_000;
/** Séances récentes gardées avec leur détail (historique et accueil hors ligne). */
export const OFFLINE_RECENT = 20;
const HISTORY_LIMIT = 20;

export type FullStats = ExerciseStats & {
  stepKg: number | null;
  incrementKg: number | null;
  setScheme: SetScheme | null;
  muscles: { primary: string[]; secondary: string[] };
};

/** Stats (comme GET /exercises/:id/stats) de toutes les machines faites ou réglées par le compte. Quatre requêtes. */
export async function allExerciseStats(db: Db, userId: string, catalog: ExerciseListItem[]): Promise<Record<number, FullStats>> {
  const rows = await db
    .select({
      exerciseId: workoutExercises.exerciseId,
      weightKg: sets.weightKg,
      reps: sets.reps,
      drops: sets.drops,
      workoutId: workouts.id,
      startedAt: workouts.startedAt,
    })
    .from(sets)
    .innerJoin(workoutExercises, eq(workoutExercises.id, sets.workoutExerciseId))
    .innerJoin(workouts, eq(workouts.id, workoutExercises.workoutId))
    .where(and(eq(workouts.userId, userId), isNotNull(workouts.finishedAt), eq(sets.isValidated, true), eq(sets.isWarmup, false)))
    .orderBy(asc(workouts.startedAt), asc(workoutExercises.position), asc(sets.position));
  const byExercise = new Map<number, typeof rows>();
  for (const r of rows) byExercise.set(r.exerciseId, [...(byExercise.get(r.exerciseId) ?? []), r]);

  const catalogIds = catalog.map((e) => e.id);
  const [steps, increments, schemes] = await Promise.all([
    stepsOf(db, userId, catalogIds),
    incrementsOf(db, userId, catalogIds),
    // Type de séries de la dernière séance terminée sur chaque machine.
    db
      .selectDistinctOn([workoutExercises.exerciseId], { exerciseId: workoutExercises.exerciseId, setScheme: workoutExercises.setScheme })
      .from(workoutExercises)
      .innerJoin(workouts, eq(workouts.id, workoutExercises.workoutId))
      .innerJoin(exercises, eq(exercises.id, workoutExercises.exerciseId))
      .where(and(eq(workouts.userId, userId), isNotNull(workouts.finishedAt)))
      .orderBy(workoutExercises.exerciseId, desc(workouts.startedAt), asc(workoutExercises.position)),
  ]);
  const scheme = new Map(schemes.map((s) => [s.exerciseId, s.setScheme]));

  const stats: Record<number, FullStats> = {};
  for (const exercise of catalog) {
    const done = byExercise.get(exercise.id) ?? [];
    if (!done.length && !increments.has(exercise.id) && !scheme.has(exercise.id)) continue;
    stats[exercise.id] = {
      ...computeStats(exercise.kind, done, HISTORY_LIMIT),
      stepKg: steps.get(exercise.id) ?? null,
      incrementKg: increments.get(exercise.id) ?? null,
      setScheme: scheme.get(exercise.id) ?? null,
      muscles: { primary: exercise.primaryMuscles.map((m) => m.slug), secondary: exercise.secondaryMuscles.map((m) => m.slug) },
    };
  }
  return stats;
}

export async function offlinePack(db: Db, userId: string, restHours: number) {
  const { items: catalog } = await listExercises(db, userId, { limit: CATALOG_ALL, offset: 0 });
  const recent = await listWorkouts(db, userId, { limit: OFFLINE_RECENT, offset: 0 });
  const [muscleGroups, stats, details, saved, ...suggestions] = await Promise.all([
    listMuscleGroups(db),
    allExerciseStats(db, userId, catalog),
    Promise.all(recent.items.map((w) => getWorkout(db, userId, w.id))),
    listSavedWorkouts(db, userId),
    workoutSuggestion(db, userId, { restHours }),
    ...SPLIT_SLUGS.map((group) => workoutSuggestion(db, userId, { restHours, group })),
  ]);
  const byGroup: Record<string, Suggestion> = { auto: suggestions[0] };
  SPLIT_SLUGS.forEach((slug, i) => (byGroup[slug] = suggestions[i + 1]));
  return { muscleGroups, catalog, stats, recent, details, saved, suggestions: byGroup };
}
