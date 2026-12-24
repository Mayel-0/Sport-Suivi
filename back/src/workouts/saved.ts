import { and, asc, desc, eq, inArray, sql } from 'drizzle-orm';
import { lastPerformances } from '../catalog/exercises.js';
import { pictoOf, type PictoId } from '../catalog/pictos.js';
import type { Db } from '../db/client.js';
import { exercises, savedWorkoutExercises, savedWorkouts, sets, workoutExercises, workouts } from '../db/schema.js';
import { HttpError } from '../errors.js';
import { incrementsOf } from './increments.js';
import type { StatSet } from './stats.js';

/**
 * Mes séances. Toutes les requêtes filtrent sur saved_workouts.user_id : la séance gardée d'un autre
 * compte répond comme si elle n'existait pas. Création rejouable (id du téléphone), comme les séances.
 */

export interface NewSavedWorkout {
  id: string;
  name: string;
  isFavorite?: boolean;
  exerciseIds: number[];
  /** Séance du jour gardée : elle devient « la dernière fois » de cette séance gardée. */
  fromWorkoutId?: string;
}
export type SavedWorkoutChanges = Partial<Pick<NewSavedWorkout, 'name' | 'isFavorite' | 'exerciseIds'>>;

export interface SavedExercise {
  exerciseId: number;
  name: string;
  kind: 'weighted' | 'bodyweight';
  picto: PictoId | null;
  /** Meilleure série de la dernière séance terminée sur cette machine. */
  last: StatSet | null;
  /** Cran réglé sur la fiche, sinon plus petit écart entre deux charges saisies (R2 du guide) ; null sans les deux. */
  stepKg: number | null;
}
export interface SavedWorkout {
  id: string;
  name: string;
  isFavorite: boolean;
  createdAt: Date;
  /** Fin de la dernière séance terminée faite depuis celle-ci, null si jamais refaite. */
  lastDoneAt: Date | null;
  exercises: SavedExercise[];
}

const notFound = () => new HttpError(404, 'Séance gardée introuvable');

type Executor = Db | Parameters<Parameters<Db['transaction']>[0]>[0];

async function ownSaved(db: Executor, userId: string, id: string) {
  const [row] = await db
    .select({ id: savedWorkouts.id })
    .from(savedWorkouts)
    .where(and(eq(savedWorkouts.id, id), eq(savedWorkouts.userId, userId)));
  return row;
}

/** Machines visibles par le compte (catalogue commun ou machines perso), dans l'ordre, sans doublon. */
async function checkExercises(db: Executor, userId: string, ids: number[]): Promise<number[]> {
  const unique = [...new Set(ids)];
  if (!unique.length) return [];
  const found = await db
    .select({ id: exercises.id })
    .from(exercises)
    .where(and(inArray(exercises.id, unique), sql`(${exercises.ownerId} is null or ${exercises.ownerId} = ${userId})`));
  if (found.length !== unique.length) throw new HttpError(404, 'Exercice introuvable');
  return unique;
}

async function writeExercises(db: Executor, savedId: string, ids: number[]) {
  await db.delete(savedWorkoutExercises).where(eq(savedWorkoutExercises.savedWorkoutId, savedId));
  if (ids.length) await db.insert(savedWorkoutExercises).values(ids.map((exerciseId, i) => ({ savedWorkoutId: savedId, position: i + 1, exerciseId })));
}

/** Rattache une séance du compte à la séance gardée (sans effet si la séance n'est pas à lui). */
async function link(db: Executor, userId: string, workoutId: string, savedId: string) {
  await db.update(workouts).set({ savedWorkoutId: savedId }).where(and(eq(workouts.id, workoutId), eq(workouts.userId, userId)));
}

export async function createSavedWorkout(db: Db, userId: string, input: NewSavedWorkout) {
  return db.transaction(async (tx) => {
    if (await ownSaved(tx, userId, input.id)) return { created: false, item: await getSavedWorkout(tx, userId, input.id) };
    const ids = await checkExercises(tx, userId, input.exerciseIds);
    const inserted = await tx
      .insert(savedWorkouts)
      .values({ id: input.id, userId, name: input.name, isFavorite: input.isFavorite ?? false })
      .onConflictDoNothing({ target: savedWorkouts.id })
      .returning({ id: savedWorkouts.id });
    if (!inserted.length) throw new HttpError(409, 'Identifiant déjà utilisé'); // id d'un autre compte
    await writeExercises(tx, input.id, ids);
    if (input.fromWorkoutId) await link(tx, userId, input.fromWorkoutId, input.id);
    return { created: true, item: await getSavedWorkout(tx, userId, input.id) };
  });
}

export async function updateSavedWorkout(db: Db, userId: string, id: string, changes: SavedWorkoutChanges) {
  return db.transaction(async (tx) => {
    if (!(await ownSaved(tx, userId, id))) throw notFound();
    const { exerciseIds, ...fields } = changes;
    if (Object.keys(fields).length) await tx.update(savedWorkouts).set(fields).where(eq(savedWorkouts.id, id));
    if (exerciseIds) await writeExercises(tx, id, await checkExercises(tx, userId, exerciseIds));
    return getSavedWorkout(tx, userId, id);
  });
}

export async function deleteSavedWorkout(db: Db, userId: string, id: string) {
  const deleted = await db
    .delete(savedWorkouts)
    .where(and(eq(savedWorkouts.id, id), eq(savedWorkouts.userId, userId)))
    .returning({ id: savedWorkouts.id });
  if (!deleted.length) throw notFound();
}

/** Séance gardée liée à une nouvelle séance : celle d'un autre compte (ou supprimée) est ignorée. */
export async function ownSavedId(db: Executor, userId: string, id: string | undefined): Promise<string | null> {
  return id && (await ownSaved(db, userId, id)) ? id : null;
}

/**
 * Cran par machine : celui réglé sur la fiche, sinon le plus petit écart entre deux charges
 * différentes déjà saisies (deux requêtes).
 */
export async function stepsOf(db: Executor, userId: string, ids: number[]): Promise<Map<number, number>> {
  const [history, settings] = await Promise.all([historySteps(db, userId, ids), incrementsOf(db, userId, ids)]);
  return new Map([...history, ...settings]);
}

async function historySteps(db: Executor, userId: string, ids: number[]): Promise<Map<number, number>> {
  if (!ids.length) return new Map();
  const rows = await db.execute<{ exercise_id: number; step: string }>(sql`
    with charges as (
      select distinct ${workoutExercises.exerciseId} as exercise_id, ${sets.weightKg} as kg
      from ${sets}
      join ${workoutExercises} on ${workoutExercises.id} = ${sets.workoutExerciseId}
      join ${workouts} on ${workouts.id} = ${workoutExercises.workoutId}
      where ${workouts.userId} = ${userId} and ${sets.weightKg} > 0
        and ${inArray(workoutExercises.exerciseId, ids)}
    ), ecarts as (
      select exercise_id, kg - lag(kg) over (partition by exercise_id order by kg) as gap from charges
    )
    select exercise_id, min(gap) as step from ecarts where gap > 0 group by exercise_id`);
  return new Map(rows.rows.map((r) => [Number(r.exercise_id), Number(r.step)]));
}

/** Séances gardées du compte : favorites d'abord, puis la plus récemment faite. Cinq requêtes, pas de N+1. */
export async function listSavedWorkouts(db: Executor, userId: string, onlyId?: string): Promise<SavedWorkout[]> {
  const lastDoneAt = sql<Date | null>`(select max(w.finished_at) from workouts w where w.saved_workout_id = "saved_workouts"."id" and w.user_id = ${userId})`;
  const saved = await db
    .select({ id: savedWorkouts.id, name: savedWorkouts.name, isFavorite: savedWorkouts.isFavorite, createdAt: savedWorkouts.createdAt, lastDoneAt })
    .from(savedWorkouts)
    .where(and(eq(savedWorkouts.userId, userId), onlyId ? eq(savedWorkouts.id, onlyId) : undefined))
    .orderBy(desc(savedWorkouts.isFavorite), sql`${lastDoneAt} desc nulls last`, desc(savedWorkouts.createdAt));
  if (!saved.length) return [];
  const items = await db
    .select({
      savedWorkoutId: savedWorkoutExercises.savedWorkoutId,
      exerciseId: exercises.id,
      name: sql<string>`coalesce(${exercises.nameFr}, ${exercises.name})`,
      kind: exercises.kind,
      sourceId: exercises.sourceId,
    })
    .from(savedWorkoutExercises)
    .innerJoin(exercises, eq(exercises.id, savedWorkoutExercises.exerciseId))
    .where(inArray(savedWorkoutExercises.savedWorkoutId, saved.map((s) => s.id)))
    .orderBy(asc(savedWorkoutExercises.position));
  const machines = [...new Map(items.map((i) => [i.exerciseId, { id: i.exerciseId, kind: i.kind }])).values()];
  const [last, steps] = await Promise.all([lastPerformances(db as Db, userId, machines), stepsOf(db, userId, machines.map((m) => m.id))]);
  return saved.map((s) => ({
    ...s,
    lastDoneAt: s.lastDoneAt ? new Date(s.lastDoneAt) : null,
    exercises: items
      .filter((i) => i.savedWorkoutId === s.id)
      .map((i) => ({
        exerciseId: i.exerciseId,
        name: i.name,
        kind: i.kind,
        picto: pictoOf(i.sourceId),
        last: last.get(i.exerciseId) ?? null,
        stepKg: steps.get(i.exerciseId) ?? null,
      })),
  }));
}

async function getSavedWorkout(db: Executor, userId: string, id: string): Promise<SavedWorkout> {
  const [item] = await listSavedWorkouts(db, userId, id);
  if (!item) throw notFound();
  return item;
}

/** Pour l'export : les séances gardées du compte, sans calcul. */
export async function exportSavedWorkouts(db: Db, userId: string) {
  const list = await listSavedWorkouts(db, userId);
  return list.map(({ id, name, isFavorite, createdAt, lastDoneAt, exercises: items }) => ({
    id,
    name,
    isFavorite,
    createdAt,
    lastDoneAt,
    exercises: items.map((e, i) => ({ position: i + 1, exerciseId: e.exerciseId, name: e.name })),
  }));
}
