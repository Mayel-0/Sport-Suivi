import { readFileSync } from 'node:fs';
import { eq, isNull, sql } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { createUser } from '../auth/users.js';
import { exerciseMuscles, exercisePortions, exercises, muscleGroups, sets, workoutExercises, workouts } from '../db/schema.js';
import { testDbUrl, useTestDb } from '../test/db.js';
import { SOURCE_SAMPLE } from '../test/fixtures.js';
import { BODYWEIGHT_SOURCE_IDS } from './bodyweight.js';
import { importCatalog, toCatalogRow } from './import.js';
import { MUSCLES_REVUS } from './muscles-revus.js';
import { NAMES_FR } from './names-fr.js';
import { MUSCLE_GROUPS } from './reference.js';

describe('conversion d’un exercice source', () => {
  it('traduit le nom et le matériel, regroupe les muscles sans doublon', () => {
    expect(toCatalogRow(SOURCE_SAMPLE[2])).toEqual({
      sourceId: 'Seated_Cable_Rows',
      name: 'Seated Cable Rows',
      nameFr: 'Tirage horizontal à la poulie',
      equipment: 'cable',
      kind: 'weighted',
      primary: ['lats', 'traps'],
      secondary: ['biceps', 'shoulders'],
      portions: ['back_thickness'],
      secondaryPortions: ['back_width', 'shoulders_rear'],
    });
  });

  it('classe « body only » en poids du corps et garde le nom anglais sans traduction', () => {
    expect(toCatalogRow(SOURCE_SAMPLE[3]).kind).toBe('bodyweight');
    expect(toCatalogRow(SOURCE_SAMPLE[4]).nameFr).toBeNull();
  });

  it('classe en poids du corps les dips et tractions rangés en « other », pas le Svend press ni la traction assistée', () => {
    const other = (id: string) => toCatalogRow({ id, name: id, category: 'strength', equipment: 'other', primaryMuscles: [], secondaryMuscles: [] }).kind;
    expect(other('Dips_-_Chest_Version')).toBe('bodyweight');
    expect(other('One_Arm_Chin-Up')).toBe('bodyweight');
    expect(other('Suspended_Push-Up')).toBe('bodyweight');
    expect(toCatalogRow(SOURCE_SAMPLE[4]).kind).toBe('weighted');
    expect(other('Band_Assisted_Pull-Up')).toBe('weighted');
  });

  it('la migration 0006 reclasse exactement la liste du code', () => {
    const migration = readFileSync(new URL('../../drizzle/0006_poids_du_corps.sql', import.meta.url), 'utf8');
    const list = /"source_id" IN \(([^)]*)\)/.exec(migration)?.[1] ?? '';
    const ids = [...list.matchAll(/'([^']+)'/g)].map((m) => m[1]);
    expect(new Set(ids)).toEqual(BODYWEIGHT_SOURCE_IDS);
  });

  it('chaque exercice traduit est relu, et un muscle n’est jamais à la fois principal et secondaire', () => {
    for (const id of Object.keys(NAMES_FR)) expect(MUSCLES_REVUS[id], id).toBeDefined();
    for (const [id, revue] of Object.entries(MUSCLES_REVUS)) {
      expect(revue.secondary?.filter((m) => revue.primary?.includes(m)) ?? [], id).toEqual([]);
      expect(revue.secondaryPortions?.filter((p) => revue.portions?.includes(p)) ?? [], id).toEqual([]);
    }
  });

  it('« middle back » part dans les trapèzes et le cou dans son groupe', () => {
    const row = toCatalogRow({ id: 'X', name: 'X', category: 'strength', equipment: 'cable', primaryMuscles: ['middle back', 'neck'], secondaryMuscles: [] });
    expect(row.primary).toEqual(['traps', 'neck']);
    expect(row.portions).toEqual([]);
  });

  it('a au moins 60 exercices courants traduits et 16 groupes musculaires', () => {
    expect(Object.keys(NAMES_FR).length).toBeGreaterThanOrEqual(60);
    expect(MUSCLE_GROUPS).toHaveLength(16);
  });
});

describe.skipIf(!testDbUrl)('import du catalogue', () => {
  const { db } = useTestDb();

  it('importe sans les étirements, avec les muscles principaux et secondaires', async () => {
    expect(await importCatalog(db, SOURCE_SAMPLE)).toEqual({ exercises: 5, translated: 4 });
    expect(await db.$count(muscleGroups)).toBe(16);
    const [press] = await db.select().from(exercises).where(eq(exercises.sourceId, 'Leg_Press'));
    expect(press).toMatchObject({ name: 'Leg Press', nameFr: 'Presse à cuisses', equipment: 'machine', imageUrl: null });
    expect(await db.$count(exerciseMuscles, eq(exerciseMuscles.exerciseId, press.id))).toBe(4);
  });

  it('se relance sans doublon et sans toucher aux machines perso', async () => {
    const user = await createUser(db, 'mael@test.fr', 'un-mot-de-passe-solide');
    await importCatalog(db, SOURCE_SAMPLE);
    const [perso] = await db.insert(exercises).values({ name: 'Presse, salle de Bordeaux', ownerId: user.id }).returning();

    await importCatalog(db, SOURCE_SAMPLE);

    expect(await db.$count(exercises, isNull(exercises.ownerId))).toBe(5);
    expect(await db.$count(exerciseMuscles)).toBe(15);
    expect(await db.$count(exercisePortions)).toBe(7); // butterfly 2, rowing 3, pompes 2
    expect(await db.select().from(exercises).where(eq(exercises.id, perso.id))).toEqual([perso]);
  });

  it('migration 0006 : Dips passe au poids du corps, ses séries à 0 kg deviennent sans lest, rien n’est perdu', async () => {
    const user = await createUser(db, 'mael@test.fr', 'un-mot-de-passe-solide');
    const [dips] = await db.insert(exercises).values({ name: 'Dips', source: 'free-exercise-db', sourceId: 'Dips_-_Chest_Version', kind: 'weighted' }).returning();
    const [press] = await db.insert(exercises).values({ name: 'Leg Press', source: 'free-exercise-db', sourceId: 'Leg_Press', kind: 'weighted' }).returning();
    const [workout] = await db.insert(workouts).values({ userId: user.id }).returning();
    const [onDips, onPress] = await db
      .insert(workoutExercises)
      .values([{ workoutId: workout.id, exerciseId: dips.id, position: 1 }, { workoutId: workout.id, exerciseId: press.id, position: 2 }])
      .returning();
    await db.insert(sets).values([
      { workoutExerciseId: onDips.id, position: 1, weightKg: 0, reps: 10, isValidated: true },
      { workoutExerciseId: onDips.id, position: 2, weightKg: 10, reps: 6, isValidated: true },
      { workoutExerciseId: onPress.id, position: 1, weightKg: 0, reps: 12, isValidated: true },
    ]);

    const migration = readFileSync(new URL('../../drizzle/0006_poids_du_corps.sql', import.meta.url), 'utf8');
    for (const statement of migration.split('--> statement-breakpoint')) await db.execute(sql.raw(statement));

    const kinds = await db.select({ id: exercises.id, kind: exercises.kind }).from(exercises).orderBy(exercises.id);
    expect(kinds).toEqual([{ id: dips.id, kind: 'bodyweight' }, { id: press.id, kind: 'weighted' }]);
    const after = await db.select({ we: sets.workoutExerciseId, weightKg: sets.weightKg, reps: sets.reps }).from(sets).orderBy(sets.workoutExerciseId, sets.position);
    expect(after).toEqual(
      expect.arrayContaining([
        { we: onDips.id, weightKg: null, reps: 10 },
        { we: onDips.id, weightKg: 10, reps: 6 },
        { we: onPress.id, weightKg: 0, reps: 12 },
      ]),
    );
    expect(after).toHaveLength(3);
  });

  it('refuse un fichier source mal formé sans rien écrire', async () => {
    await expect(importCatalog(db, [{ id: 'x' }])).rejects.toThrow();
    await expect(importCatalog(db, [])).rejects.toThrow();
    expect(await db.$count(exercises)).toBe(0);
  });
});
