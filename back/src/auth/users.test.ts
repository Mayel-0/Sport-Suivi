import { describe, expect, it } from 'vitest';
import { exercises, users, workoutExercises, workouts } from '../db/schema.js';
import { testDbUrl, useTestDb } from '../test/db.js';
import { createUser, deleteUser, setPassword } from './users.js';

describe.skipIf(!testDbUrl)('comptes', () => {
  const { db } = useTestDb();

  it('refuse un mot de passe trop court ou un email invalide', async () => {
    await expect(createUser(db, 'a@test.fr', 'court')).rejects.toThrow(/12 caractères/);
    await expect(createUser(db, 'pas-un-email', 'un-mot-de-passe-solide')).rejects.toThrow();
  });

  it('refuse un doublon d’email, casse comprise', async () => {
    await createUser(db, 'a@test.fr', 'un-mot-de-passe-solide');
    await expect(createUser(db, 'A@Test.fr', 'un-mot-de-passe-solide')).rejects.toThrow();
  });

  it('hache le mot de passe en argon2id', async () => {
    await createUser(db, 'a@test.fr', 'un-mot-de-passe-solide');
    const [row] = await db.select().from(users);
    expect(row.passwordHash).toMatch(/^\$argon2id\$/);
  });

  it('signale un compte inconnu au changement de mot de passe', async () => {
    expect(await setPassword(db, 'inconnu@test.fr', 'un-mot-de-passe-solide')).toBe(false);
  });

  it('supprime un compte avec ses séances et ses machines perso utilisées', async () => {
    const user = await createUser(db, 'a@test.fr', 'un-mot-de-passe-solide');
    const [machine] = await db.insert(exercises).values({ name: 'Presse, salle de Bordeaux', ownerId: user.id }).returning();
    const [workout] = await db.insert(workouts).values({ userId: user.id }).returning();
    await db.insert(workoutExercises).values({ workoutId: workout.id, exerciseId: machine.id, position: 1 });

    await deleteUser(db, user.id);

    expect(await db.select().from(users)).toHaveLength(0);
    expect(await db.select().from(exercises)).toHaveLength(0);
    expect(await db.select().from(workouts)).toHaveLength(0);
  });
});
