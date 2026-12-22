import { eq, isNull } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { createUser } from '../auth/users.js';
import { exerciseMuscles, exercises, muscleGroups } from '../db/schema.js';
import { testDbUrl, useTestDb } from '../test/db.js';
import { SOURCE_SAMPLE } from '../test/fixtures.js';
import { importCatalog, toCatalogRow } from './import.js';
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
      primary: ['lats'],
      secondary: ['biceps', 'shoulders'],
    });
  });

  it('classe « body only » en poids du corps et garde le nom anglais sans traduction', () => {
    expect(toCatalogRow(SOURCE_SAMPLE[3]).kind).toBe('bodyweight');
    expect(toCatalogRow(SOURCE_SAMPLE[4]).nameFr).toBeNull();
  });

  it('a au moins 60 exercices courants traduits et 15 groupes musculaires', () => {
    expect(Object.keys(NAMES_FR).length).toBeGreaterThanOrEqual(60);
    expect(MUSCLE_GROUPS).toHaveLength(15);
  });
});

describe.skipIf(!testDbUrl)('import du catalogue', () => {
  const { db } = useTestDb();

  it('importe sans les étirements, avec les muscles principaux et secondaires', async () => {
    expect(await importCatalog(db, SOURCE_SAMPLE)).toEqual({ exercises: 5, translated: 4 });
    expect(await db.$count(muscleGroups)).toBe(15);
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
    expect(await db.$count(exerciseMuscles)).toBe(13);
    expect(await db.select().from(exercises).where(eq(exercises.id, perso.id))).toEqual([perso]);
  });

  it('refuse un fichier source mal formé sans rien écrire', async () => {
    await expect(importCatalog(db, [{ id: 'x' }])).rejects.toThrow();
    await expect(importCatalog(db, [])).rejects.toThrow();
    expect(await db.$count(exercises)).toBe(0);
  });
});
