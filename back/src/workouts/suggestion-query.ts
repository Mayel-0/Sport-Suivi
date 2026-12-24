import { and, asc, desc, eq, exists, inArray, isNotNull, sql } from 'drizzle-orm';
import { lastPerformances, listExercises, portionsOf } from '../catalog/exercises.js';
import { pictoOf, type PictoId } from '../catalog/pictos.js';
import type { StatSet } from './stats.js';
import type { MuscleSlug } from '../catalog/reference.js';
import type { Db } from '../db/client.js';
import { exerciseMuscles, exercises, muscleGroups, sets, workoutExercises, workouts } from '../db/schema.js';
import {
  chooseExercises,
  chooseSplit,
  MAX_EXERCISES,
  type PastExercise,
  type PastWorkout,
  type SplitSlug,
  type SuggestedExercise,
} from './suggestion.js';

/** Séances lues pour la proposition : environ six mois à quatre séances par semaine. */
const HISTORY_WORKOUTS = 100;
// Candidats du catalogue par muscle : de quoi compléter même si les premiers sont déjà faits.
const CATALOG_PER_MUSCLE = 2 * MAX_EXERCISES;

export interface SuggestionOptions {
  restHours: number;
  group?: SplitSlug;
  now?: Date;
}

export interface Suggestion {
  status: 'choose' | 'suggested';
  /** Muscles du groupe : le corps de l'accueil les colore. */
  split: { slug: SplitSlug; name: string; muscles: readonly MuscleSlug[] } | null;
  reason: string;
  allRecent: boolean;
  restHours: number;
  /** Avec la meilleure série de la dernière séance terminée où l'exercice a été fait. */
  exercises: (SuggestedExercise & { last: StatSet | null; picto: PictoId | null })[];
  splits: { slug: SplitSlug; name: string; lastWorkedAt: Date | null }[];
}

/**
 * Exercices réellement faits (au moins une série validée hors échauffement) de ces séances,
 * avec leurs muscles principaux, dans l'ordre de la séance. Une requête pour toutes les séances.
 * Les ids doivent déjà être filtrés sur le compte connecté.
 */
export async function doneExercises(db: Db, workoutIds: string[]): Promise<Map<string, PastExercise[]>> {
  const byWorkout = new Map<string, Map<number, PastExercise>>(workoutIds.map((id) => [id, new Map()]));
  if (!workoutIds.length) return new Map();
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
        inArray(workoutExercises.workoutId, workoutIds),
        exists(
          db
            .select({ one: sql`1` })
            .from(sets)
            .where(and(eq(sets.workoutExerciseId, workoutExercises.id), eq(sets.isValidated, true), eq(sets.isWarmup, false))),
        ),
      ),
    )
    .orderBy(asc(workoutExercises.position));

  for (const row of rows) {
    const exercisesOf = byWorkout.get(row.workoutId)!;
    const seen = exercisesOf.get(row.exerciseId);
    const muscle = row.muscle as MuscleSlug;
    exercisesOf.set(
      row.exerciseId,
      seen
        ? { ...seen, primaryMuscles: [...seen.primaryMuscles, muscle] }
        : { exerciseId: row.exerciseId, name: row.name, kind: row.kind, primaryMuscles: [muscle] },
    );
  }
  const portions = await portionsOf(db, [...new Set(rows.map((r) => r.exerciseId))]);
  const primaryPortions = (id: number) => portions.get(id)!.filter((p) => p.role === 'primary').map((p) => p.slug);
  return new Map([...byWorkout].map(([id, list]) => [id, [...list.values()].map((e) => ({ ...e, portions: primaryPortions(e.exerciseId) }))]));
}

/** Pictogrammes de ces exercices (une requête). */
export async function pictosOf(db: Db, ids: number[]): Promise<Map<number, PictoId | null>> {
  if (!ids.length) return new Map();
  const rows = await db.select({ id: exercises.id, sourceId: exercises.sourceId }).from(exercises).where(inArray(exercises.id, ids));
  return new Map(rows.map((r) => [r.id, pictoOf(r.sourceId)]));
}

/** Dernières séances terminées du compte, la plus récente en premier. Deux requêtes, pas de N+1. */
async function loadHistory(db: Db, userId: string): Promise<PastWorkout[]> {
  const recent = await db
    .select({ id: workouts.id, finishedAt: workouts.finishedAt })
    .from(workouts)
    .where(and(eq(workouts.userId, userId), isNotNull(workouts.finishedAt)))
    .orderBy(desc(workouts.finishedAt))
    .limit(HISTORY_WORKOUTS);
  const done = await doneExercises(db, recent.map((w) => w.id));
  return recent.map((w) => ({ finishedAt: w.finishedAt!, exercises: done.get(w.id) ?? [] }));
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
        const candidates: PastExercise[] = items.map((e) => ({
          exerciseId: e.id,
          name: e.name,
          kind: e.kind,
          primaryMuscles: [muscle],
          portions: e.portions.filter((p) => p.role === 'primary').map((p) => p.slug),
        }));
        return [muscle, candidates] as const;
      }),
    ),
  );
  const chosen = chooseExercises(choice.split, history, catalog);
  const [last, pictos] = await Promise.all([lastPerformances(db, userId, chosen), pictosOf(db, chosen.map((e) => e.id))]);
  return {
    ...base,
    status: 'suggested',
    split: { slug: choice.split.slug, name: choice.split.name, muscles: choice.split.muscles },
    allRecent: choice.allRecent,
    exercises: chosen.map((e) => ({ ...e, last: last.get(e.id) ?? null, picto: pictos.get(e.id) ?? null })),
  };
}
