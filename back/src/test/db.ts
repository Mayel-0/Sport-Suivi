import { sql } from 'drizzle-orm';
import { afterAll, beforeEach } from 'vitest';
import { createDb } from '../db/client.js';

export const testDbUrl = process.env.TEST_DATABASE_URL;

/** Base de test vidée avant chaque test. À appeler dans un describe.skipIf(!testDbUrl). */
export function useTestDb() {
  const handle = createDb(testDbUrl!);
  beforeEach(async () => {
    await handle.db.execute(
      sql`truncate users, muscle_groups, exercises, exercise_muscles, workouts, workout_exercises, sets, sessions, saved_workouts, saved_workout_exercises, body_weights restart identity cascade`,
    );
  });
  afterAll(() => handle.pool.end());
  return handle;
}
