import { and, asc, eq, exists, inArray, isNull, like, or, sql, type SQL } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import { exerciseMuscles, exercises, muscleGroups } from '../db/schema.js';
import { equipmentName, type EquipmentCode, type MuscleSlug } from './reference.js';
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
}

export interface ExerciseFilters {
  q?: string;
  muscle?: MuscleSlug;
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
};
interface ExerciseRow {
  id: number;
  name: string;
  nameFr: string | null;
  sourceName: string;
  equipment: string | null;
  kind: 'weighted' | 'bodyweight';
  ownerId: string | null;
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

async function withMuscles(db: Db, rows: ExerciseRow[]): Promise<Exercise[]> {
  const muscles = await musclesOf(db, rows.map((r) => r.id));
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
  }));
}

const hasPrimaryMuscle = (db: Db, slug: MuscleSlug) =>
  exists(
    db
      .select({ one: sql`1` })
      .from(exerciseMuscles)
      .innerJoin(muscleGroups, eq(muscleGroups.id, exerciseMuscles.muscleGroupId))
      .where(
        and(
          eq(exerciseMuscles.exerciseId, exercises.id),
          eq(exerciseMuscles.role, 'primary'),
          eq(muscleGroups.slug, slug),
        ),
      ),
  );

/**
 * Recherche paginée. Ordre : machines perso, puis exercices traduits, puis noms anglais ;
 * alphabétique dans chaque bloc. Le filtre muscle porte sur le muscle principal.
 */
export async function listExercises(db: Db, userId: string, filters: ExerciseFilters) {
  const conditions: (SQL | undefined)[] = [
    visibleTo(userId),
    filters.muscle && hasPrimaryMuscle(db, filters.muscle),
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
        asc(sql`${exercises.ownerId} is null`),
        asc(sql`${exercises.nameFr} is null`),
        asc(displayName),
        asc(exercises.id),
      )
      .limit(filters.limit)
      .offset(filters.offset),
    db.$count(exercises, where),
  ]);
  return { items: await withMuscles(db, rows), total };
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
