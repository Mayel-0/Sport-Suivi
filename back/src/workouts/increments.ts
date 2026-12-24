import { and, eq, inArray } from 'drizzle-orm';
import { getExercise } from '../catalog/exercises.js';
import type { Db } from '../db/client.js';
import { exerciseSettings, exercises } from '../db/schema.js';
import { HttpError } from '../errors.js';

type Executor = Db | Parameters<Parameters<Db['transaction']>[0]>[0];

/**
 * Cran de la machine réglé sur la fiche, par compte et par machine. Facultatif : null le retire.
 * Une machine que le compte ne voit pas (machine perso d'un autre) répond 404.
 */
export async function setIncrement(db: Db, userId: string, exerciseId: number, incrementKg: number | null) {
  if (!(await getExercise(db, userId, exerciseId))) throw new HttpError(404, 'Exercice introuvable');
  if (incrementKg === null) {
    await db.delete(exerciseSettings).where(and(eq(exerciseSettings.userId, userId), eq(exerciseSettings.exerciseId, exerciseId)));
  } else {
    await db
      .insert(exerciseSettings)
      .values({ userId, exerciseId, incrementKg })
      .onConflictDoUpdate({ target: [exerciseSettings.userId, exerciseSettings.exerciseId], set: { incrementKg } });
  }
  return { exerciseId, incrementKg };
}

/** Crans réglés par le compte, pour ces machines. */
export async function incrementsOf(db: Executor, userId: string, ids: number[]): Promise<Map<number, number>> {
  if (!ids.length) return new Map();
  const rows = await db
    .select({ exerciseId: exerciseSettings.exerciseId, incrementKg: exerciseSettings.incrementKg })
    .from(exerciseSettings)
    .where(and(eq(exerciseSettings.userId, userId), inArray(exerciseSettings.exerciseId, ids)));
  return new Map(rows.map((r) => [r.exerciseId, r.incrementKg]));
}

/** Pour l'export : les crans réglés du compte, avec le nom de la machine. */
export async function exportIncrements(db: Db, userId: string) {
  return db
    .select({ exerciseId: exerciseSettings.exerciseId, name: exercises.name, nameFr: exercises.nameFr, incrementKg: exerciseSettings.incrementKg })
    .from(exerciseSettings)
    .innerJoin(exercises, eq(exercises.id, exerciseSettings.exerciseId))
    .where(eq(exerciseSettings.userId, userId));
}
