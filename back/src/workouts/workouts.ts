import { and, asc, desc, eq, gte, inArray, isNotNull, isNull, sql } from 'drizzle-orm';
import { getExercise } from '../catalog/exercises.js';
import type { Db } from '../db/client.js';
import { exercises, sets, workoutExercises, workouts, type SET_SCHEMES, type SetDrop } from '../db/schema.js';
import { HttpError } from '../errors.js';
import { computeStats, type ExerciseKind, type ExerciseStats } from './stats.js';
import { incrementsOf } from './increments.js';
import { ownSavedId, stepsOf } from './saved.js';
import { summarizeWorkouts } from './summary.js';

/**
 * Séances. Toutes les requêtes passent par workouts.user_id : une séance, un exercice de séance
 * ou une série d'un autre compte répond comme s'il n'existait pas.
 *
 * Les identifiants sont générés par le téléphone (hors ligne) : chaque création est rejouable.
 * Renvoyer la même création rend l'élément existant (created: false) au lieu d'un doublon.
 */

const HISTORY_LIMIT = 20;

export interface NewWorkout {
  id: string;
  startedAt: Date;
  note?: string | null;
  /** Refaite depuis Mes séances. */
  savedWorkoutId?: string;
}
export interface WorkoutChanges {
  note?: string | null;
  finishedAt?: Date;
}
export type SetScheme = (typeof SET_SCHEMES)[number];

export interface NewWorkoutExercise {
  id: string;
  exerciseId: number;
}
export interface SetValues {
  weightKg: number | null;
  reps: number;
  isWarmup: boolean;
  isValidated: boolean;
  /** Paliers d'un drop set, après le premier (weightKg, reps). */
  drops: SetDrop[];
}
export type NewSet = SetValues & { id: string; performedAt?: Date };

const notFound = (what: string) => new HttpError(404, `${what} introuvable`);
const idTaken = () => new HttpError(409, 'Identifiant déjà utilisé');

/** Erreur PostgreSQL d'origine (drizzle l'enveloppe dans `cause`). */
function pgError(err: unknown): { code?: string; constraint?: string } {
  const e = err as { code?: string; constraint?: string; cause?: unknown };
  return e?.code ? e : ((e?.cause as { code?: string; constraint?: string }) ?? {});
}

function translateDbError(err: unknown): never {
  const { code, constraint } = pgError(err);
  if (code === '23505' && constraint === 'workouts_one_active_idx') {
    throw new HttpError(409, 'Une séance est déjà en cours');
  }
  if (code === '23514' && constraint === 'workouts_finished_after_start') {
    throw new HttpError(400, 'La fin de séance est avant son début');
  }
  throw err;
}

const workoutColumns = {
  id: workouts.id,
  startedAt: workouts.startedAt,
  finishedAt: workouts.finishedAt,
  note: workouts.note,
};
const setColumns = {
  id: sets.id,
  position: sets.position,
  weightKg: sets.weightKg,
  reps: sets.reps,
  isWarmup: sets.isWarmup,
  isValidated: sets.isValidated,
  drops: sets.drops,
};

/** Base ou transaction en cours. */
type Executor = Db | Parameters<Parameters<Db['transaction']>[0]>[0];

async function ownWorkout(db: Executor, userId: string, id: string) {
  const [row] = await db
    .select(workoutColumns)
    .from(workouts)
    .where(and(eq(workouts.id, id), eq(workouts.userId, userId)));
  return row;
}

async function ownWorkoutExercise(db: Db, userId: string, id: string) {
  const [row] = await db
    .select({ id: workoutExercises.id, workoutId: workoutExercises.workoutId, exerciseId: workoutExercises.exerciseId, position: workoutExercises.position, kind: exercises.kind })
    .from(workoutExercises)
    .innerJoin(workouts, eq(workouts.id, workoutExercises.workoutId))
    .innerJoin(exercises, eq(exercises.id, workoutExercises.exerciseId))
    .where(and(eq(workoutExercises.id, id), eq(workouts.userId, userId)));
  return row;
}

async function ownSet(db: Db, userId: string, id: string) {
  const [row] = await db
    .select({ ...setColumns, workoutExerciseId: sets.workoutExerciseId, kind: exercises.kind })
    .from(sets)
    .innerJoin(workoutExercises, eq(workoutExercises.id, sets.workoutExerciseId))
    .innerJoin(workouts, eq(workouts.id, workoutExercises.workoutId))
    .innerJoin(exercises, eq(exercises.id, workoutExercises.exerciseId))
    .where(and(eq(sets.id, id), eq(workouts.userId, userId)));
  return row;
}

/**
 * Nouvelle séance. Si une autre est restée ouverte (autre appareil, déconnexion en pleine séance),
 * elle est close à sa dernière série, ou à défaut à son début : les deux séances sont gardées.
 */
export async function createWorkout(db: Db, userId: string, input: NewWorkout) {
  return db
    .transaction(async (tx) => {
      const existing = await ownWorkout(tx, userId, input.id);
      if (existing) return { created: false, item: existing };
      await tx
        .update(workouts)
        .set({
          finishedAt: sql`greatest(${workouts.startedAt}, coalesce((
            select max(s.performed_at) from sets s
            join workout_exercises we on we.id = s.workout_exercise_id
            where we.workout_id = "workouts"."id"), ${workouts.startedAt}))`,
        })
        .where(and(eq(workouts.userId, userId), isNull(workouts.finishedAt)));
      const inserted = await tx
        .insert(workouts)
        .values({ id: input.id, userId, startedAt: input.startedAt, note: input.note ?? null, savedWorkoutId: await ownSavedId(tx, userId, input.savedWorkoutId) })
        .onConflictDoNothing({ target: workouts.id })
        .returning(workoutColumns);
      // Conflit d'id sans séance à nous : l'id appartient à un autre compte.
      if (!inserted.length) throw idTaken();
      return { created: true, item: inserted[0] };
    })
    .catch(translateDbError);
}

export async function listWorkouts(db: Db, userId: string, page: { limit: number; offset: number; active?: boolean; from?: Date }) {
  // active : seulement la séance en cours (l'accueil propose de la reprendre).
  const where = and(
    eq(workouts.userId, userId),
    page.active ? isNull(workouts.finishedAt) : undefined,
    page.from ? gte(workouts.startedAt, page.from) : undefined,
  );
  const [items, total] = await Promise.all([
    db
      .select({
        ...workoutColumns,
        // Nom qualifié en dur : dans une sous-requête, drizzle écrirait "id" sans table.
        exerciseCount: sql<number>`(select count(*)::int from workout_exercises we where we.workout_id = "workouts"."id")`,
      })
      .from(workouts)
      .where(where)
      .orderBy(desc(workouts.startedAt))
      .limit(page.limit)
      .offset(page.offset),
    db.$count(workouts, where),
  ]);
  // Pour l'historique : groupe travaillé et PR battu (page entière, pas une requête par séance).
  const summaries = await summarizeWorkouts(db, userId, items);
  return { items: items.map((w) => ({ ...w, ...summaries.get(w.id)! })), total };
}

/** Séance complète : exercices dans l'ordre, séries dans l'ordre. Deux requêtes, pas de N+1. */
export async function getWorkout(db: Db, userId: string, id: string) {
  const workout = await ownWorkout(db, userId, id);
  if (!workout) throw notFound('Séance');
  const items = await db
    .select({
      id: workoutExercises.id,
      exerciseId: workoutExercises.exerciseId,
      position: workoutExercises.position,
      name: sql<string>`coalesce(${exercises.nameFr}, ${exercises.name})`,
      kind: exercises.kind,
      setScheme: workoutExercises.setScheme,
    })
    .from(workoutExercises)
    .innerJoin(exercises, eq(exercises.id, workoutExercises.exerciseId))
    .where(eq(workoutExercises.workoutId, id))
    .orderBy(asc(workoutExercises.position));
  const allSets = items.length
    ? await db
        .select({ ...setColumns, workoutExerciseId: sets.workoutExerciseId })
        .from(sets)
        .where(inArray(sets.workoutExerciseId, items.map((i) => i.id)))
        .orderBy(asc(sets.position))
    : [];
  return {
    ...workout,
    exercises: items.map((item) => ({
      ...item,
      sets: allSets.filter((s) => s.workoutExerciseId === item.id).map(({ workoutExerciseId: _, ...s }) => s),
    })),
  };
}

export async function updateWorkout(db: Db, userId: string, id: string, changes: WorkoutChanges) {
  const { finishedAt, ...rest } = changes;
  const [row] = await db
    .update(workouts)
    // Horloge du téléphone en retard sur le début enregistré : la fin ne passe jamais avant le début.
    .set(finishedAt ? { ...rest, finishedAt: sql`greatest(${finishedAt.toISOString()}::timestamptz, ${workouts.startedAt})` } : rest)
    .where(and(eq(workouts.id, id), eq(workouts.userId, userId)))
    .returning(workoutColumns)
    .catch(translateDbError);
  if (!row) throw notFound('Séance');
  return row;
}

export async function deleteWorkout(db: Db, userId: string, id: string) {
  const deleted = await db
    .delete(workouts)
    .where(and(eq(workouts.id, id), eq(workouts.userId, userId)))
    .returning({ id: workouts.id });
  if (!deleted.length) throw notFound('Séance');
}

export async function addWorkoutExercise(db: Db, userId: string, workoutId: string, input: NewWorkoutExercise) {
  if (!(await ownWorkout(db, userId, workoutId))) throw notFound('Séance');
  // Catalogue commun ou machine perso du compte : la machine perso d'un autre est introuvable.
  const exercise = await getExercise(db, userId, input.exerciseId);
  if (!exercise) throw notFound('Exercice');
  const inserted = await db
    .insert(workoutExercises)
    .values({
      id: input.id,
      workoutId,
      exerciseId: exercise.id,
      position: sql`(select coalesce(max(${workoutExercises.position}), 0) + 1 from ${workoutExercises} where ${workoutExercises.workoutId} = ${workoutId})`,
    })
    .onConflictDoNothing({ target: workoutExercises.id })
    .returning({ id: workoutExercises.id, position: workoutExercises.position });
  const item = (position: number) => ({ id: input.id, exerciseId: exercise.id, position, name: exercise.name, kind: exercise.kind });
  if (inserted.length) return { created: true, item: item(inserted[0].position) };
  const existing = await ownWorkoutExercise(db, userId, input.id);
  if (!existing || existing.workoutId !== workoutId || existing.exerciseId !== exercise.id) throw idTaken();
  return { created: false, item: item(existing.position) };
}

export async function updateWorkoutExercise(db: Db, userId: string, id: string, changes: { setScheme: SetScheme | null }) {
  if (!(await ownWorkoutExercise(db, userId, id))) throw notFound('Exercice de séance');
  const [row] = await db
    .update(workoutExercises)
    .set(changes)
    .where(eq(workoutExercises.id, id))
    .returning({ id: workoutExercises.id, setScheme: workoutExercises.setScheme });
  return row;
}

export async function deleteWorkoutExercise(db: Db, userId: string, id: string) {
  if (!(await ownWorkoutExercise(db, userId, id))) throw notFound('Exercice de séance');
  await db.delete(workoutExercises).where(eq(workoutExercises.id, id));
}

/** Poids du corps : le poids saisi est un lest ; 0 kg = sans lest (null), jamais « 0 kg » affiché. */
const ballast = (kind: ExerciseKind, weightKg: number | null) => (kind === 'bodyweight' && weightKg === 0 ? null : weightKg);

export async function addSet(db: Db, userId: string, workoutExerciseId: string, input: NewSet) {
  const parent = await ownWorkoutExercise(db, userId, workoutExerciseId);
  if (!parent) throw notFound('Exercice de séance');
  const inserted = await db
    .insert(sets)
    .values({
      ...input,
      weightKg: ballast(parent.kind, input.weightKg),
      drops: input.drops.map((d) => ({ ...d, weightKg: ballast(parent.kind, d.weightKg) })),
      workoutExerciseId,
      position: sql`(select coalesce(max(${sets.position}), 0) + 1 from ${sets} where ${sets.workoutExerciseId} = ${workoutExerciseId})`,
    })
    .onConflictDoNothing({ target: sets.id })
    .returning(setColumns);
  if (inserted.length) return { created: true, item: inserted[0] };
  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- kind : interne, pas renvoyé
  const { workoutExerciseId: parentId, kind, ...existing } = (await ownSet(db, userId, input.id)) ?? {};
  if (parentId !== workoutExerciseId) throw idTaken();
  return { created: false, item: existing };
}

export async function updateSet(db: Db, userId: string, id: string, changes: Partial<SetValues>) {
  const current = await ownSet(db, userId, id);
  if (!current) throw notFound('Série');
  const values = {
    ...changes,
    ...(changes.weightKg !== undefined && { weightKg: ballast(current.kind, changes.weightKg) }),
    ...(changes.drops && { drops: changes.drops.map((d) => ({ ...d, weightKg: ballast(current.kind, d.weightKg) })) }),
  };
  const [row] = await db.update(sets).set(values).where(eq(sets.id, id)).returning(setColumns);
  return row;
}

export async function deleteSet(db: Db, userId: string, id: string) {
  if (!(await ownSet(db, userId, id))) throw notFound('Série');
  await db.delete(sets).where(eq(sets.id, id));
}

/** Dernière fois, PR et historique, sur les séries validées hors échauffement des séances terminées. */
/**
 * `stepKg` : cran de la machine (réglé sur la fiche, sinon plus petit écart entre deux charges saisies), null sinon.
 * `incrementKg` : cran réglé sur la fiche seulement.
 * `setScheme` : type de séries de la dernière fois sur la machine, null si rien n'avait été choisi.
 */
export async function exerciseStats(db: Db, userId: string, exerciseId: number): Promise<ExerciseStats & { stepKg: number | null; incrementKg: number | null; setScheme: SetScheme | null; muscles: { primary: string[]; secondary: string[] } }> {
  const exercise = await getExercise(db, userId, exerciseId);
  if (!exercise) throw notFound('Exercice');
  const rows = await db
    .select({ weightKg: sets.weightKg, reps: sets.reps, drops: sets.drops, workoutId: workouts.id, startedAt: workouts.startedAt })
    .from(sets)
    .innerJoin(workoutExercises, eq(workoutExercises.id, sets.workoutExerciseId))
    .innerJoin(workouts, eq(workouts.id, workoutExercises.workoutId))
    .where(
      and(
        eq(workouts.userId, userId),
        eq(workoutExercises.exerciseId, exerciseId),
        isNotNull(workouts.finishedAt),
        eq(sets.isValidated, true),
        eq(sets.isWarmup, false),
      ),
    )
    .orderBy(asc(workouts.startedAt), asc(workoutExercises.position), asc(sets.position));
  const [steps, increments, [lastScheme]] = await Promise.all([
    stepsOf(db, userId, [exerciseId]),
    incrementsOf(db, userId, [exerciseId]),
    // Type de séries de la dernière séance terminée sur la machine : le dernier choix est repris (null = aucun).
    db
      .select({ setScheme: workoutExercises.setScheme })
      .from(workoutExercises)
      .innerJoin(workouts, eq(workouts.id, workoutExercises.workoutId))
      .where(and(eq(workouts.userId, userId), eq(workoutExercises.exerciseId, exerciseId), isNotNull(workouts.finishedAt)))
      .orderBy(desc(workouts.startedAt), asc(workoutExercises.position))
      .limit(1),
  ]);
  return {
    ...computeStats(exercise.kind, rows, HISTORY_LIMIT),
    stepKg: steps.get(exerciseId) ?? null,
    // Cran réglé sur la fiche (null = pas réglé) : il passe avant celui appris pendant la séance.
    incrementKg: increments.get(exerciseId) ?? null,
    setScheme: lastScheme?.setScheme ?? null,
    // Gardés avec la séance sur le téléphone : le bilan colore le corps même sans réseau.
    muscles: { primary: exercise.primaryMuscles.map((m) => m.slug), secondary: exercise.secondaryMuscles.map((m) => m.slug) },
  };
}
