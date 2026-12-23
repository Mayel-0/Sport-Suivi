import { inArray, sql } from 'drizzle-orm';
import { z } from 'zod';
import type { Db } from '../db/client.js';
import { exerciseMuscles, exercisePortions, exercises, muscleGroups } from '../db/schema.js';
import { isBodyweight } from './bodyweight.js';
import { MUSCLES_REVUS } from './muscles-revus.js';
import { NAMES_FR } from './names-fr.js';
import { MUSCLE_GROUPS, SOURCE_EQUIPMENT, SOURCE_MUSCLES, type MuscleSlug, type PortionSlug } from './reference.js';
import { searchText } from './search.js';

export const SOURCE = 'free-exercise-db';
// Étirements et cardio n'ont pas de charge à suivre : pas dans le catalogue.
const SKIPPED_CATEGORIES = new Set(['stretching', 'cardio']);

const sourceExerciseSchema = z.object({
  id: z.string().min(1).max(200),
  name: z.string().min(1).max(200),
  category: z.string(),
  equipment: z.string().nullable(),
  primaryMuscles: z.array(z.string()),
  secondaryMuscles: z.array(z.string()),
});
export type SourceExercise = z.infer<typeof sourceExerciseSchema>;
export const sourceFileSchema = z.array(sourceExerciseSchema);

interface CatalogRow {
  sourceId: string;
  name: string;
  nameFr: string | null;
  equipment: string | null;
  kind: 'weighted' | 'bodyweight';
  primary: MuscleSlug[];
  secondary: MuscleSlug[];
  portions: PortionSlug[];
  secondaryPortions: PortionSlug[];
}

const mapMuscles = (names: string[]) => [
  ...new Set(names.flatMap((n) => (SOURCE_MUSCLES[n] ? [SOURCE_MUSCLES[n]] : []))),
];

/**
 * Exercice source → ligne du catalogue (traduction, matériel, muscles regroupés). Un exercice
 * revu (muscles-revus.ts) prend ses muscles et faisceaux de la revue.
 */
export function toCatalogRow(source: SourceExercise): CatalogRow {
  const equipment = source.equipment ? (SOURCE_EQUIPMENT[source.equipment] ?? 'other') : null;
  const revue = MUSCLES_REVUS[source.id];
  const primary = revue?.primary ?? mapMuscles(source.primaryMuscles);
  // Un groupe principal n'est pas aussi secondaire (ex. traps + middle back → trapèzes).
  const secondary = (revue?.secondary ?? mapMuscles(source.secondaryMuscles)).filter((m) => !primary.includes(m));
  const portions = revue?.portions ?? [];
  return {
    sourceId: source.id,
    name: source.name,
    nameFr: NAMES_FR[source.id] ?? null,
    equipment,
    kind: isBodyweight(source.id, equipment) ? 'bodyweight' : 'weighted',
    primary,
    secondary,
    portions,
    secondaryPortions: (revue?.secondaryPortions ?? []).filter((p) => !portions.includes(p)),
  };
}

/** Crée ou met à jour les groupes musculaires (par slug). */
export async function seedMuscleGroups(db: Pick<Db, 'insert'>) {
  await db
    .insert(muscleGroups)
    .values(MUSCLE_GROUPS.map((g, i) => ({ slug: g.slug, name: g.name, sortOrder: i })))
    .onConflictDoUpdate({
      target: muscleGroups.slug,
      set: { name: sql`excluded.name`, sortOrder: sql`excluded.sort_order` },
    });
}

/**
 * Importe le catalogue commun. Relançable : met à jour les exercices déjà importés (même
 * source + id), ne touche jamais aux machines perso (source null) et ne supprime rien.
 */
export async function importCatalog(db: Db, data: unknown) {
  const rows = sourceFileSchema
    .parse(data)
    .filter((e) => !SKIPPED_CATEGORIES.has(e.category))
    .map(toCatalogRow);
  if (!rows.length) throw new Error('Fichier source sans exercice à importer.');

  return db.transaction(async (tx) => {
    await seedMuscleGroups(tx);
    const groupIds = new Map((await tx.select().from(muscleGroups)).map((g) => [g.slug, g.id]));

    const saved = await tx
      .insert(exercises)
      .values(
        rows.map((r) => ({
          source: SOURCE,
          sourceId: r.sourceId,
          name: r.name,
          nameFr: r.nameFr,
          search: searchText(r.name, r.nameFr),
          equipment: r.equipment,
          kind: r.kind,
        })),
      )
      .onConflictDoUpdate({
        target: [exercises.source, exercises.sourceId],
        set: {
          name: sql`excluded.name`,
          nameFr: sql`excluded.name_fr`,
          search: sql`excluded.search`,
          equipment: sql`excluded.equipment`,
          kind: sql`excluded.kind`,
        },
      })
      .returning({ id: exercises.id, sourceId: exercises.sourceId });

    const ids = new Map(saved.map((s) => [s.sourceId, s.id]));
    const links = rows.flatMap((r) => {
      const exerciseId = ids.get(r.sourceId)!;
      return [
        ...r.primary.map((m) => ({ exerciseId, muscleGroupId: groupIds.get(m)!, role: 'primary' as const })),
        ...r.secondary.map((m) => ({ exerciseId, muscleGroupId: groupIds.get(m)!, role: 'secondary' as const })),
      ];
    });
    await tx.delete(exerciseMuscles).where(inArray(exerciseMuscles.exerciseId, [...ids.values()]));
    if (links.length) await tx.insert(exerciseMuscles).values(links);

    const portionLinks = rows.flatMap((r) => {
      const exerciseId = ids.get(r.sourceId)!;
      return [
        ...r.portions.map((portion) => ({ exerciseId, portion, role: 'primary' as const })),
        ...r.secondaryPortions.map((portion) => ({ exerciseId, portion, role: 'secondary' as const })),
      ];
    });
    await tx.delete(exercisePortions).where(inArray(exercisePortions.exerciseId, [...ids.values()]));
    if (portionLinks.length) await tx.insert(exercisePortions).values(portionLinks);

    return { exercises: rows.length, translated: rows.filter((r) => r.nameFr).length };
  });
}
