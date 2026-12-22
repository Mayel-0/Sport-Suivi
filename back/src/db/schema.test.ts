import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { testDbUrl, useTestDb } from '../test/db.js';
import { exercises, users, workoutExercises, workouts } from './schema.js';

// Comportement voulu des contraintes, vérifié sur une vraie base.
describe.skipIf(!testDbUrl)('schéma : contraintes de suppression', () => {
  const { db } = useTestDb();

  async function userWithMachineInWorkout() {
    const [user] = await db.insert(users).values({ email: 'a@test.fr', passwordHash: 'x' }).returning();
    const [machine] = await db.insert(exercises).values({ name: 'Presse', ownerId: user.id }).returning();
    const [workout] = await db.insert(workouts).values({ userId: user.id }).returning();
    await db.insert(workoutExercises).values({ workoutId: workout.id, exerciseId: machine.id, position: 1 });
    return { user, machine };
  }

  it("un DELETE brut sur users échoue si ses machines ont servi : passer par deleteUser", async () => {
    const { user } = await userWithMachineInWorkout();
    await expect(db.delete(users).where(eq(users.id, user.id))).rejects.toThrow();
  });

  it('refuse de supprimer un exercice utilisé en séance (historique protégé)', async () => {
    const { machine } = await userWithMachineInWorkout();
    await expect(db.delete(exercises).where(eq(exercises.id, machine.id))).rejects.toThrow();
  });
});
