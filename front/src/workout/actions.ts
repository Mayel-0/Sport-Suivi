import type { Exercise, ExerciseStats, SetValues, Suggestion, Workout } from '../api';
import { flush } from './sync';
import { transact, type LocalState, type LocalWorkout, type Op } from './store';

/**
 * Gestes de la séance. Chacun enregistre sur le téléphone la séance modifiée et la requête
 * à envoyer, dans la même écriture, puis tente l'envoi.
 */

const newId = () => crypto.randomUUID();

class NoActiveWorkout extends Error {
  constructor() {
    super('Aucune séance en cours');
  }
}

async function apply(change: (workout: LocalWorkout) => { workout: LocalWorkout | null; op: Omit<Op, 'id'> }) {
  await transact((state: LocalState) => {
    if (!state.active) throw new NoActiveWorkout();
    const { workout, op } = change(state.active);
    return { ...state, active: workout, outbox: [...state.outbox, { id: newId(), ...op }] };
  });
  void flush();
}

const mapExercise = (workout: LocalWorkout, weId: string, fn: (e: LocalWorkout['exercises'][number]) => LocalWorkout['exercises'][number]) => ({
  ...workout,
  exercises: workout.exercises.map((e) => (e.id === weId ? fn(e) : e)),
});

/** Groupe de la séance proposée : son nom et ses muscles. */
type WorkoutSplit = { name: string; muscles: readonly string[] };

/** Démarre une séance, sauf s'il y en a déjà une en cours (on la renvoie). */
export async function startWorkout(split?: WorkoutSplit): Promise<LocalWorkout> {
  const workout: LocalWorkout = {
    id: newId(),
    startedAt: new Date().toISOString(),
    exercises: [],
    ...(split && { title: split.name, muscles: [...split.muscles] }),
  };
  const state = await transact((s) =>
    s.active
      ? s
      : {
          ...s,
          active: workout,
          outbox: [...s.outbox, { id: newId(), method: 'POST', path: '/workouts', body: { id: workout.id, startedAt: workout.startedAt } }],
        },
  );
  void flush();
  return state.active!;
}

/** Séance proposée acceptée : une séance avec ses exercices, enregistrée sur le téléphone d'abord. */
export async function startSuggestedWorkout(exercises: Pick<Exercise, 'id' | 'name' | 'kind'>[], split?: WorkoutSplit): Promise<LocalWorkout> {
  const workout = await startWorkout(split);
  for (const exercise of exercises) await addExercise(exercise);
  return workout;
}

/** Garde la proposition reçue pour l'afficher hors ligne. */
export async function rememberSuggestion(suggestion: Suggestion): Promise<void> {
  await transact((s) => ({ ...s, suggestion }));
}

/** Choix « Combien de machines ? » retenu pour la prochaine fois. */
export async function rememberMachineCount(machineCount: number): Promise<void> {
  await transact((s) => ({ ...s, machineCount }));
}

/** Onglet de départ retenu pour la prochaine ouverture. */
export async function rememberDepartMode(departMode: NonNullable<LocalState['departMode']>): Promise<void> {
  await transact((s) => ({ ...s, departMode }));
}

export const addExercise = (exercise: Pick<Exercise, 'id' | 'name' | 'kind'>) =>
  apply((w) => {
    const id = newId();
    return {
      workout: { ...w, exercises: [...w.exercises, { id, exerciseId: exercise.id, name: exercise.name, kind: exercise.kind, sets: [] }] },
      op: { method: 'POST', path: `/workouts/${w.id}/exercises`, body: { id, exerciseId: exercise.id } },
    };
  });

export const removeExercise = (weId: string) =>
  apply((w) => ({
    workout: { ...w, exercises: w.exercises.filter((e) => e.id !== weId) },
    op: { method: 'DELETE', path: `/workout-exercises/${weId}` },
  }));

export const addSet = (weId: string, values: SetValues & { isWarmup: boolean }) =>
  apply((w) => {
    const id = newId();
    return {
      workout: mapExercise(w, weId, (e) => ({ ...e, sets: [...e.sets, { id, ...values }] })),
      // performedAt : sert au serveur à clore la séance à sa dernière série si elle reste ouverte.
      op: { method: 'POST', path: `/workout-exercises/${weId}/sets`, body: { id, ...values, isValidated: true, performedAt: new Date().toISOString() } },
    };
  });

/** Correction d'une série validée (poids, répétitions, échauffement). */
export const updateSet = (weId: string, setId: string, values: SetValues & { isWarmup: boolean }) =>
  apply((w) => ({
    workout: mapExercise(w, weId, (e) => ({ ...e, sets: e.sets.map((s) => (s.id === setId ? { ...s, ...values } : s)) })),
    op: { method: 'PATCH', path: `/sets/${setId}`, body: values },
  }));

export const removeSet = (weId: string, setId: string) =>
  apply((w) => ({
    workout: mapExercise(w, weId, (e) => ({ ...e, sets: e.sets.filter((s) => s.id !== setId) })),
    op: { method: 'DELETE', path: `/sets/${setId}` },
  }));

export const finishWorkout = () =>
  apply((w) => ({ workout: null, op: { method: 'PATCH', path: `/workouts/${w.id}`, body: { finishedAt: new Date().toISOString() } } }));

export const abandonWorkout = () => apply((w) => ({ workout: null, op: { method: 'DELETE', path: `/workouts/${w.id}` } }));

/** Garde la dernière fois et le PR avec la séance : ils restent affichés hors ligne. */
export async function rememberStats(weId: string, stats: ExerciseStats): Promise<void> {
  await transact((s) => (s.active ? { ...s, active: mapExercise(s.active, weId, (e) => ({ ...e, previous: stats })) } : s));
}

/** Séance en cours trouvée sur le serveur (autre appareil, données locales effacées) : on la reprend ici. */
export async function resumeServerWorkout(workout: Workout): Promise<void> {
  await transact((s) =>
    s.active
      ? s
      : {
          ...s,
          active: {
            id: workout.id,
            startedAt: workout.startedAt,
            exercises: workout.exercises.map((e) => ({
              id: e.id,
              exerciseId: e.exerciseId,
              name: e.name,
              kind: e.kind,
              sets: e.sets.filter((set) => set.isValidated).map(({ id, weightKg, reps, isWarmup }) => ({ id, weightKg, reps, isWarmup })),
            })),
          },
        },
  );
}
