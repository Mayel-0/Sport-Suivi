import { and, asc, desc, eq, exists, inArray, isNull, like, or, sql, type SQL } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import { exerciseMuscles, exercisePortions, exercises, muscleGroups, sets, workoutExercises, workouts } from '../db/schema.js';
import { isBetter, type StatSet } from '../workouts/stats.js';
import { equipmentName, PORTIONS, type EquipmentCode, type MuscleSlug, type PortionSlug } from './reference.js';
import { COMMON_SOURCES } from '../workouts/places.js';
import { pictoOf, type PictoId } from './pictos.js';
import { searchText, searchWords } from './search.js';

export interface Muscle {
  slug: string;
  name: string;
}

export interface Exercise {
  id: number;
  name: string;
  /** Nom d'origine (anglais) quand le nom affiché est une traduction. */
  originalName: string | null;
  equipment: string | null;
  equipmentName: string | null;
  kind: 'weighted' | 'bodyweight';
  isCustom: boolean;
  primaryMuscles: Muscle[];
  secondaryMuscles: Muscle[];
  /** Faisceaux (épaule avant…), seulement pour les exercices revus ; vide sinon. */
  portions: Portion[];
  /** Pictogramme de Léa (catalog/pictos.ts), null = repli neutre. */
  picto: PictoId | null;
}

export interface Portion {
  slug: PortionSlug;
  name: string;
  role: 'primary' | 'secondary';
}

export interface ExerciseListItem extends Exercise {
  /** Meilleure série de la dernière séance terminée sur cet exercice (le compte connecté), sinon null. */
  last: StatSet | null;
}

export interface ExerciseFilters {
  q?: string;
  /** Un ou plusieurs muscles principaux (l'un d'eux suffit). */
  muscle?: MuscleSlug | MuscleSlug[];
  equipment?: EquipmentCode;
  limit: number;
  offset: number;
}

export interface NewExercise {
  name: string;
  equipment: EquipmentCode;
  primaryMuscles: MuscleSlug[];
  secondaryMuscles: MuscleSlug[];
}

/** Catalogue commun + machines perso de l'utilisateur, jamais celles d'un autre. */
const visibleTo = (userId: string) => or(isNull(exercises.ownerId), eq(exercises.ownerId, userId));
const displayName = sql<string>`coalesce(${exercises.nameFr}, ${exercises.name})`;

const exerciseColumns = {
  id: exercises.id,
  name: displayName,
  nameFr: exercises.nameFr,
  sourceName: exercises.name,
  equipment: exercises.equipment,
  kind: exercises.kind,
  ownerId: exercises.ownerId,
  sourceId: exercises.sourceId,
};
interface ExerciseRow {
  id: number;
  name: string;
  nameFr: string | null;
  sourceName: string;
  equipment: string | null;
  kind: 'weighted' | 'bodyweight';
  ownerId: string | null;
  sourceId: string | null;
}

/** Muscles de plusieurs exercices en une requête (pas de N+1). */
async function musclesOf(db: Db, ids: number[]) {
  if (!ids.length) return new Map<number, { primary: Muscle[]; secondary: Muscle[] }>();
  const links = await db
    .select({ exerciseId: exerciseMuscles.exerciseId, role: exerciseMuscles.role, slug: muscleGroups.slug, name: muscleGroups.name })
    .from(exerciseMuscles)
    .innerJoin(muscleGroups, eq(muscleGroups.id, exerciseMuscles.muscleGroupId))
    .where(inArray(exerciseMuscles.exerciseId, ids))
    .orderBy(asc(muscleGroups.sortOrder));
  const byExercise = new Map(ids.map((id) => [id, { primary: [] as Muscle[], secondary: [] as Muscle[] }]));
  for (const { exerciseId, role, slug, name } of links) byExercise.get(exerciseId)![role].push({ slug, name });
  return byExercise;
}

const PORTION_NAME = new Map<string, string>(PORTIONS.map((p) => [p.slug, p.name]));
const PORTION_ORDER = new Map<string, number>(PORTIONS.map((p, i) => [p.slug, i]));

/** Faisceaux de plusieurs exercices en une requête, principaux d'abord, dans l'ordre de PORTIONS. */
export async function portionsOf(db: Db, ids: number[]): Promise<Map<number, Portion[]>> {
  const byExercise = new Map<number, Portion[]>(ids.map((id) => [id, []]));
  if (!ids.length) return byExercise;
  const links = await db
    .select({ exerciseId: exercisePortions.exerciseId, slug: exercisePortions.portion, role: exercisePortions.role })
    .from(exercisePortions)
    .where(inArray(exercisePortions.exerciseId, ids));
  const sorted = links.toSorted(
    (a, b) => (a.role === b.role ? 0 : a.role === 'primary' ? -1 : 1) || PORTION_ORDER.get(a.slug)! - PORTION_ORDER.get(b.slug)!,
  );
  for (const { exerciseId, slug, role } of sorted) byExercise.get(exerciseId)!.push({ slug, name: PORTION_NAME.get(slug)!, role });
  return byExercise;
}

async function withMuscles(db: Db, rows: ExerciseRow[]): Promise<Exercise[]> {
  const ids = rows.map((r) => r.id);
  const [muscles, portions] = await Promise.all([musclesOf(db, ids), portionsOf(db, ids)]);
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    originalName: r.nameFr ? r.sourceName : null,
    equipment: r.equipment,
    equipmentName: equipmentName(r.equipment),
    kind: r.kind,
    isCustom: r.ownerId !== null,
    primaryMuscles: muscles.get(r.id)!.primary,
    secondaryMuscles: muscles.get(r.id)!.secondary,
    portions: portions.get(r.id)!,
    picto: pictoOf(r.sourceId),
  }));
}

/** Au moins un de ces muscles en principal (filtre « Dos » = grand dorsal, trapèzes, lombaires). */
const hasPrimaryMuscle = (db: Db, slugs: MuscleSlug[]) =>
  exists(
    db
      .select({ one: sql`1` })
      .from(exerciseMuscles)
      .innerJoin(muscleGroups, eq(muscleGroups.id, exerciseMuscles.muscleGroupId))
      .where(
        and(
          eq(exerciseMuscles.exerciseId, exercises.id),
          eq(exerciseMuscles.role, 'primary'),
          inArray(muscleGroups.slug, slugs),
        ),
      ),
  );

/** Série comptée (validée, hors échauffement, séance terminée) du compte sur l'exercice courant. */
const countedSetOf = (userId: string) => sql`exists (
  select 1 from ${workoutExercises} we
  join ${workouts} w on w.id = we.workout_id
  join ${sets} s on s.workout_exercise_id = we.id
  where we.exercise_id = "exercises"."id" and w.user_id = ${userId}
    and w.finished_at is not null and s.is_validated and not s.is_warmup)`;

/**
 * Dernière fois sur chaque exercice de la page : la meilleure série de la séance terminée la
 * plus récente. Une requête pour toute la page.
 */
export async function lastPerformances(db: Db, userId: string, rows: { id: number; kind: 'weighted' | 'bodyweight' }[]) {
  const last = new Map<number, StatSet>();
  if (!rows.length) return last;
  const found = await db
    .select({ exerciseId: workoutExercises.exerciseId, weightKg: sets.weightKg, reps: sets.reps })
    .from(sets)
    .innerJoin(workoutExercises, eq(workoutExercises.id, sets.workoutExerciseId))
    .innerJoin(workouts, eq(workouts.id, workoutExercises.workoutId))
    .where(
      and(
        eq(workouts.userId, userId),
        inArray(workoutExercises.exerciseId, rows.map((r) => r.id)),
        eq(sets.isValidated, true),
        eq(sets.isWarmup, false),
        sql`${workouts.id} = (
          select w2.id from workouts w2
          join workout_exercises we2 on we2.workout_id = w2.id
          join sets s2 on s2.workout_exercise_id = we2.id
          where w2.user_id = ${userId} and we2.exercise_id = ${workoutExercises.exerciseId}
            and w2.finished_at is not null and s2.is_validated and not s2.is_warmup
          order by w2.started_at desc, w2.id desc limit 1)`,
      ),
    );
  const kind = new Map(rows.map((r) => [r.id, r.kind]));
  for (const { exerciseId, weightKg, reps } of found) {
    const best = last.get(exerciseId);
    if (!best || isBetter(kind.get(exerciseId)!, { weightKg, reps }, best)) last.set(exerciseId, { weightKg, reps });
  }
  return last;
}

/**
 * Recherche paginée. Ordre : exercices déjà faits par le compte, puis machines perso, puis
 * exercices courants (workouts/places.ts), puis exercices traduits, puis noms anglais ; alphabétique dans chaque bloc. Le filtre muscle porte
 * sur le muscle principal.
 */
export async function listExercises(db: Db, userId: string, filters: ExerciseFilters): Promise<{ items: ExerciseListItem[]; total: number }> {
  const conditions: (SQL | undefined)[] = [
    visibleTo(userId),
    filters.muscle && hasPrimaryMuscle(db, [filters.muscle].flat()),
    filters.equipment && eq(exercises.equipment, filters.equipment),
    ...searchWords(filters.q ?? '').map((word) => like(exercises.search, `%${word}%`)),
  ];
  const where = and(...conditions);
  const [rows, total] = await Promise.all([
    db
      .select(exerciseColumns)
      .from(exercises)
      .where(where)
      .orderBy(
        desc(countedSetOf(userId)),
        asc(sql`${exercises.ownerId} is null`),
        // Exercices courants (places de la proposition) avant le reste du catalogue.
        sql`array_position(array[${sql.join(COMMON_SOURCES.map((id) => sql`${id}`), sql`, `)}]::text[], ${exercises.sourceId}) asc nulls last`,
        asc(sql`${exercises.nameFr} is null`),
        asc(displayName),
        asc(exercises.id),
      )
      .limit(filters.limit)
      .offset(filters.offset),
    db.$count(exercises, where),
  ]);
  const [items, last] = await Promise.all([withMuscles(db, rows), lastPerformances(db, userId, rows)]);
  return { items: items.map((e) => ({ ...e, last: last.get(e.id) ?? null })), total };
}

export async function getExercise(db: Db, userId: string, id: number): Promise<Exercise | undefined> {
  const rows = await db
    .select(exerciseColumns)
    .from(exercises)
    .where(and(eq(exercises.id, id), visibleTo(userId)));
  return rows.length ? (await withMuscles(db, rows))[0] : undefined;
}

/** Machine perso : toujours rattachée à l'utilisateur connecté. */
export async function createExercise(db: Db, userId: string, input: NewExercise): Promise<Exercise> {
  const id = await db.transaction(async (tx) => {
    const [created] = await tx
      .insert(exercises)
      .values({
        name: input.name,
        search: searchText(input.name),
        equipment: input.equipment,
        kind: input.equipment === 'body_only' ? 'bodyweight' : 'weighted',
        ownerId: userId,
      })
      .returning({ id: exercises.id });
    const slugs = [...input.primaryMuscles, ...input.secondaryMuscles];
    const groups = await tx.select().from(muscleGroups).where(inArray(muscleGroups.slug, slugs));
    const groupId = new Map(groups.map((g) => [g.slug, g.id]));
    if (groupId.size !== new Set(slugs).size) throw new Error('Groupes musculaires absents : lancer catalog:import');
    await tx.insert(exerciseMuscles).values([
      ...input.primaryMuscles.map((m) => ({ exerciseId: created.id, muscleGroupId: groupId.get(m)!, role: 'primary' as const })),
      ...input.secondaryMuscles.map((m) => ({ exerciseId: created.id, muscleGroupId: groupId.get(m)!, role: 'secondary' as const })),
    ]);
    return created.id;
  });
  return (await getExercise(db, userId, id))!;
}

export const listMuscleGroups = (db: Db): Promise<Muscle[]> =>
  db.select({ slug: muscleGroups.slug, name: muscleGroups.name }).from(muscleGroups).orderBy(asc(muscleGroups.sortOrder));
