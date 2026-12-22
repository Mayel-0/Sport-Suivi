import { and, asc, desc, eq, exists, inArray, isNotNull, sql } from 'drizzle-orm';
import { listExercises } from '../catalog/exercises.js';
import type { MuscleSlug } from '../catalog/reference.js';
import type { Db } from '../db/client.js';
import { exerciseMuscles, exercises, muscleGroups, sets, workoutExercises, workouts } from '../db/schema.js';
import {
  chooseExercises,
  chooseSplit,
  MAX_EXERCISES,
  MIN_EXERCISES,
  type PastExercise,
  type PastWorkout,
  type SplitSlug,
  type SuggestedExercise,
} from './suggestion.js';

/** Séances lues pour la proposition : environ six mois à quatre séances par semaine. */
const HISTORY_WORKOUTS = 100;
// Candidats du catalogue par muscle : de quoi compléter même si les premiers sont déjà faits.
const CATALOG_PER_MUSCLE = MIN_EXERCISES + MAX_EXERCISES;

export interface SuggestionOptions {
  restHours: number;
  group?: SplitSlug;
  now?: Date;
}

export interface Suggestion {
  status: 'choose' | 'suggested';
  split: { slug: SplitSlug; name: string } | null;
  reason: string;
  allRecent: boolean;
  restHours: number;
  exercises: SuggestedExercise[];
  splits: { slug: SplitSlug; name: string; lastWorkedAt: Date | null }[];
}

/**
 * Dernières séances terminées du compte, la plus récente en premier, avec les exercices
 * réellement faits (au moins une série validée hors échauffement) et leurs muscles principaux.
 * Deux requêtes, pas de N+1.
 */
async function loadHistory(db: Db, userId: string): Promise<PastWorkout[]> {
  const recent = await db
    .select({ id: workouts.id, finishedAt: workouts.finishedAt })
    .from(workouts)
    .where(and(eq(workouts.userId, userId), isNotNull(workouts.finishedAt)))
    .orderBy(desc(workouts.finishedAt))
    .limit(HISTORY_WORKOUTS);
  if (!recent.length) return [];

  const rows = await db
    .select({
      workoutId: workoutExercises.workoutId,
      exerciseId: exercises.id,
      name: sql<string>`coalesce(${exercises.nameFr}, ${exercises.name})`,
      kind: exercises.kind,
      muscle: muscleGroups.slug,
    })
    .from(workoutExercises)
    .innerJoin(exercises, eq(exercises.id, workoutExercises.exerciseId))
    .innerJoin(exerciseMuscles, and(eq(exerciseMuscles.exerciseId, exercises.id), eq(exerciseMuscles.role, 'primary')))
    .innerJoin(muscleGroups, eq(muscleGroups.id, exerciseMuscles.muscleGroupId))
    .where(
      and(
        inArray(workoutExercises.workoutId, recent.map((w) => w.id)),
        exists(
          db
            .select({ one: sql`1` })
            .from(sets)
            .where(and(eq(sets.workoutExerciseId, workoutExercises.id), eq(sets.isValidated, true), eq(sets.isWarmup, false))),
        ),
      ),
    )
    .orderBy(asc(workoutExercises.position));

  return recent.map((w) => {
    const byExercise = new Map<number, PastExercise>();
    for (const row of rows.filter((r) => r.workoutId === w.id)) {
      const seen = byExercise.get(row.exerciseId);
      const muscle = row.muscle as MuscleSlug;
      byExercise.set(
        row.exerciseId,
        seen
          ? { ...seen, primaryMuscles: [...seen.primaryMuscles, muscle] }
          : { exerciseId: row.exerciseId, name: row.name, kind: row.kind, primaryMuscles: [muscle] },
      );
    }
    return { finishedAt: w.finishedAt!, exercises: [...byExercise.values()] };
  });
}

/** Proposition de la prochaine séance pour le compte connecté (règles dans suggestion.ts). */
export async function workoutSuggestion(db: Db, userId: string, options: SuggestionOptions): Promise<Suggestion> {
  const now = options.now ?? new Date();
  const history = await loadHistory(db, userId);
  const choice = chooseSplit(history, now, options.restHours, options.group);
  const base = { reason: choice.reason, restHours: options.restHours, splits: choice.splits };
  if (choice.status === 'choose') return { ...base, status: 'choose', split: null, allRecent: false, exercises: [] };

  const catalog = Object.fromEntries(
    await Promise.all(
      choice.split.muscles.map(async (muscle) => {
        const { items } = await listExercises(db, userId, { muscle, limit: CATALOG_PER_MUSCLE, offset: 0 });
        const candidates: PastExercise[] = items.map((e) => ({ exerciseId: e.id, name: e.name, kind: e.kind, primaryMuscles: [muscle] }));
        return [muscle, candidates] as const;
      }),
    ),
  );
  return {
    ...base,
    status: 'suggested',
    split: { slug: choice.split.slug, name: choice.split.name },
    allRecent: choice.allRecent,
    exercises: chooseExercises(choice.split, history, catalog),
  };
}
