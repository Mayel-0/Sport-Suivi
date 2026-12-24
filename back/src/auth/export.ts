import { asc, eq } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import { exportSavedWorkouts } from '../workouts/saved.js';
import { exportIncrements } from '../workouts/increments.js';
import { bodyWeights, exerciseMuscles, exercises, muscleGroups, sets, users, workoutExercises, workouts } from '../db/schema.js';

/** Regroupe par clé en un passage (ES2023 n'a pas Map.groupBy). */
function groupBy<T, K>(rows: T[], key: (row: T) => K): Map<K, T[]> {
  const groups = new Map<K, T[]>();
  for (const row of rows) groups.set(key(row), [...(groups.get(key(row)) ?? []), row]);
  return groups;
}

/** Version du format d'export : à monter si sa forme change. */
const EXPORT_VERSION = 4; // 2 : séances gardées (Mes séances) ; 3 : baisses des séries (drops), type de séries (setScheme), cran des machines (machineSettings) ; 4 : réponses de /bienvenue (account) et poids (bodyWeights)

/**
 * Toutes les données d'un compte (RGPD, droit à la portabilité), en JSON lisible. Jamais le hash
 * du mot de passe ni les sessions. Chaque requête filtre sur le compte, pas de N+1.
 */
export async function exportAccount(db: Db, userId: string) {
  const [account] = await db
    .select({
      email: users.email,
      theme: users.theme,
      restHours: users.restHours,
      goal: users.goal,
      intensity: users.intensity,
      level: users.level,
      heightCm: users.heightCm,
      createdAt: users.createdAt,
    })
    .from(users)
    .where(eq(users.id, userId));

  const [machines, muscles, sessions, items, allSets, savedWorkouts, increments, weights] = await Promise.all([
    db
      .select({ id: exercises.id, name: exercises.name, equipment: exercises.equipment, kind: exercises.kind, createdAt: exercises.createdAt })
      .from(exercises)
      .where(eq(exercises.ownerId, userId))
      .orderBy(asc(exercises.id)),
    db
      .select({ exerciseId: exerciseMuscles.exerciseId, role: exerciseMuscles.role, slug: muscleGroups.slug })
      .from(exerciseMuscles)
      .innerJoin(exercises, eq(exercises.id, exerciseMuscles.exerciseId))
      .innerJoin(muscleGroups, eq(muscleGroups.id, exerciseMuscles.muscleGroupId))
      .where(eq(exercises.ownerId, userId)),
    db
      .select({ id: workouts.id, startedAt: workouts.startedAt, finishedAt: workouts.finishedAt, note: workouts.note, savedWorkoutId: workouts.savedWorkoutId })
      .from(workouts)
      .where(eq(workouts.userId, userId))
      .orderBy(asc(workouts.startedAt)),
    db
      .select({ id: workoutExercises.id, workoutId: workoutExercises.workoutId, position: workoutExercises.position, setScheme: workoutExercises.setScheme, exerciseId: exercises.id, name: exercises.name, nameFr: exercises.nameFr })
      .from(workoutExercises)
      .innerJoin(workouts, eq(workouts.id, workoutExercises.workoutId))
      .innerJoin(exercises, eq(exercises.id, workoutExercises.exerciseId))
      .where(eq(workouts.userId, userId))
      .orderBy(asc(workoutExercises.position)),
    db
      .select({
        workoutExerciseId: sets.workoutExerciseId,
        position: sets.position,
        weightKg: sets.weightKg,
        reps: sets.reps,
        isWarmup: sets.isWarmup,
        isValidated: sets.isValidated,
        drops: sets.drops,
        performedAt: sets.performedAt,
      })
      .from(sets)
      .innerJoin(workoutExercises, eq(workoutExercises.id, sets.workoutExerciseId))
      .innerJoin(workouts, eq(workouts.id, workoutExercises.workoutId))
      .where(eq(workouts.userId, userId))
      .orderBy(asc(sets.position)),
    exportSavedWorkouts(db, userId),
    exportIncrements(db, userId),
    db
      .select({ measuredOn: bodyWeights.measuredOn, weightKg: bodyWeights.weightKg })
      .from(bodyWeights)
      .where(eq(bodyWeights.userId, userId))
      .orderBy(asc(bodyWeights.measuredOn), asc(bodyWeights.createdAt)),
  ]);

  const musclesByExercise = groupBy(muscles, (m) => m.exerciseId);
  const itemsByWorkout = groupBy(items, (i) => i.workoutId);
  const setsByItem = groupBy(allSets, (s) => s.workoutExerciseId);
  const musclesOf = (id: number, role: 'primary' | 'secondary') =>
    (musclesByExercise.get(id) ?? []).filter((m) => m.role === role).map((m) => m.slug);
  return {
    format: 'sport-suivi-export',
    version: EXPORT_VERSION,
    exportedAt: new Date(),
    account,
    customExercises: machines.map((m) => ({ ...m, primaryMuscles: musclesOf(m.id, 'primary'), secondaryMuscles: musclesOf(m.id, 'secondary') })),
    workouts: sessions.map((w) => ({
      ...w,
      exercises: (itemsByWorkout.get(w.id) ?? []).map((i) => ({
          exerciseId: i.exerciseId,
          name: i.nameFr ?? i.name,
          position: i.position,
          setScheme: i.setScheme,
          sets: (setsByItem.get(i.id) ?? []).map(({ workoutExerciseId: _, ...s }) => s),
      })),
    })),
    savedWorkouts,
    machineSettings: increments.map((i) => ({ exerciseId: i.exerciseId, name: i.nameFr ?? i.name, incrementKg: i.incrementKg })),
    bodyWeights: weights,
  };
}
