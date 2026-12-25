import type { Exercise, ExerciseStats, SavedExercise, SavedWorkout, SetScheme, SetValues, Suggestion, Workout } from '../api';
import { insecables } from './format';
import { cible, type RefaireChoix } from './refaire';
import { addPendingWorkout } from '../offline/pack';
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
export async function startWorkout(split?: WorkoutSplit, savedWorkoutId?: string): Promise<LocalWorkout> {
  const workout: LocalWorkout = {
    id: newId(),
    startedAt: new Date().toISOString(),
    exercises: [],
    ...(split && { title: split.name, muscles: [...split.muscles] }),
    ...(savedWorkoutId && { savedWorkoutId }),
  };
  const state = await transact((s) =>
    s.active
      ? s
      : {
          ...s,
          active: workout,
          outbox: [
            ...s.outbox,
            { id: newId(), method: 'POST', path: '/workouts', body: { id: workout.id, startedAt: workout.startedAt, ...(savedWorkoutId && { savedWorkoutId }) } },
          ],
        },
  );
  void flush();
  return state.active!;
}

/** Séance proposée acceptée : une séance avec ses exercices, enregistrée sur le téléphone d'abord. */
export async function startSuggestedWorkout(exercises: NewExercise[], split?: WorkoutSplit): Promise<LocalWorkout> {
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

type NewExercise = Pick<Exercise, 'id' | 'name' | 'kind' | 'picto'>;

export const addExercise = (exercise: NewExercise, target?: LocalWorkout['exercises'][number]['target']) =>
  apply((w) => {
    const id = newId();
    const added = { id, exerciseId: exercise.id, name: exercise.name, kind: exercise.kind, picto: exercise.picto ?? null, sets: [], ...(target && { target }) };
    return {
      workout: { ...w, exercises: [...w.exercises, added] },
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

/** Correction d'une série validée (poids, répétitions, échauffement, baisses). */
export const updateSet = (weId: string, setId: string, values: SetValues & { isWarmup: boolean; drops?: SetValues[] }) =>
  apply((w) => ({
    workout: mapExercise(w, weId, (e) => ({ ...e, sets: e.sets.map((s) => (s.id === setId ? { ...s, ...values } : s)) })),
    op: { method: 'PATCH', path: `/sets/${setId}`, body: values },
  }));

/** Baisses sans repos (drop set) de la série : ajout, correction ou annulation, toujours la liste entière. */
export const setDrops = (weId: string, setId: string, drops: SetValues[]) =>
  apply((w) => ({
    workout: mapExercise(w, weId, (e) => ({ ...e, sets: e.sets.map((s) => (s.id === setId ? { ...s, drops } : s)) })),
    op: { method: 'PATCH', path: `/sets/${setId}`, body: { drops } },
  }));

export const removeSet = (weId: string, setId: string) =>
  apply((w) => ({
    workout: mapExercise(w, weId, (e) => ({ ...e, sets: e.sets.filter((s) => s.id !== setId) })),
    op: { method: 'DELETE', path: `/sets/${setId}` },
  }));

/** Termine la séance et garde sa copie pour le bilan (affiché sans réseau). */
export async function finishWorkout(): Promise<void> {
  const finishedAt = new Date().toISOString();
  const state = await transact((s) => {
    if (!s.active) throw new NoActiveWorkout();
    const op: Op = { id: newId(), method: 'PATCH', path: `/workouts/${s.active.id}`, body: { finishedAt } };
    return { ...s, active: null, bilan: { workout: s.active, finishedAt }, outbox: [...s.outbox, op] };
  });
  // Comptée tout de suite dans la dernière fois, les PR, l'historique et la proposition, même hors ligne.
  if (state.bilan) await addPendingWorkout(state.bilan).catch(() => undefined);
  void flush();
}

/** Séance du bilan gardée dans Mes séances (ou retirée) : le bouton « Garder » s'en souvient. */
export async function rememberBilanSaved(savedId: string | undefined): Promise<void> {
  await transact((s) => (s.bilan ? { ...s, bilan: { ...s.bilan, savedId } } : s));
}

export const abandonWorkout = () => apply((w) => ({ workout: null, op: { method: 'DELETE', path: `/workouts/${w.id}` } }));

/** Type de séries choisi (ou retiré, null) pour cette machine : gardé pour la fois suivante. */
export const chooseScheme = (weId: string, setScheme: SetScheme | null) =>
  apply((w) => ({
    workout: mapExercise(w, weId, (e) => ({ ...e, setScheme })),
    op: { method: 'PATCH', path: `/workout-exercises/${weId}`, body: { setScheme } },
  }));

/**
 * Garde la dernière fois et le PR avec la séance : ils restent affichés hors ligne. Le type de séries
 * de la dernière fois est repris s'il n'a pas encore été choisi, et enregistré : il reste « le dernier choix ».
 */
export async function rememberStats(weId: string, stats: ExerciseStats): Promise<void> {
  let reprend = false;
  await transact((s) => {
    const e = s.active?.exercises.find((x) => x.id === weId);
    if (!s.active || !e) return s;
    reprend = e.setScheme === undefined && !!stats.setScheme;
    const active = mapExercise(s.active, weId, (x) => ({ ...x, previous: stats, ...(reprend && { setScheme: stats.setScheme }) }));
    const op: Op = { id: newId(), method: 'PATCH', path: `/workout-exercises/${weId}`, body: { setScheme: stats.setScheme } };
    return { ...s, active, outbox: reprend ? [...s.outbox, op] : s.outbox };
  });
  if (reprend) void flush();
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
              ...(e.setScheme !== undefined && { setScheme: e.setScheme }),
              sets: e.sets
                .filter((set) => set.isValidated)
                .map(({ id, weightKg, reps, isWarmup, drops }) => ({ id, weightKg, reps, isWarmup, ...(drops?.length && { drops }) })),
            })),
          },
        },
  );
}

// ── Mes séances : chaque changement est écrit sur le téléphone avec son envoi, comme une série ──

const SAVED_PATH = '/saved-workouts';
const savedPending = (state: LocalState) => state.outbox.some((o) => o.path.startsWith(SAVED_PATH));

async function changeSaved(change: (list: SavedWorkout[]) => SavedWorkout[], op: Omit<Op, 'id'>) {
  await transact((s) => ({ ...s, saved: change(s.saved ?? []), outbox: [...s.outbox, { id: newId(), ...op }] }));
  void flush();
}

/** Liste reçue du serveur. Ignorée si des changements attendent encore leur envoi : ils seraient effacés. */
export async function rememberSaved(saved: SavedWorkout[]): Promise<void> {
  await transact((s) => (savedPending(s) ? s : { ...s, saved }));
}

export interface SavedInput {
  name: string;
  exercises: SavedExercise[];
  isFavorite?: boolean;
  /** Séance du jour gardée : elle devient « la dernière fois ». */
  fromWorkoutId?: string;
}

/** Renvoie l'id de la séance gardée. */
export async function createSaved({ name, exercises, isFavorite = false, fromWorkoutId }: SavedInput): Promise<string> {
  const id = newId();
  const now = new Date().toISOString();
  const item: SavedWorkout = { id, name, isFavorite, createdAt: now, lastDoneAt: fromWorkoutId ? now : null, exercises };
  await changeSaved((list) => [item, ...list], {
    method: 'POST',
    path: SAVED_PATH,
    body: { id, name, isFavorite, exerciseIds: exercises.map((e) => e.exerciseId), ...(fromWorkoutId && { fromWorkoutId }) },
  });
  return id;
}

export function updateSaved(id: string, changes: Partial<Pick<SavedWorkout, 'name' | 'isFavorite' | 'exercises'>>): Promise<void> {
  const { exercises, ...fields } = changes;
  return changeSaved((list) => list.map((s) => (s.id === id ? { ...s, ...changes } : s)), {
    method: 'PATCH',
    path: `${SAVED_PATH}/${id}`,
    body: { ...fields, ...(exercises && { exerciseIds: exercises.map((e) => e.exerciseId) }) },
  });
}

export const deleteSaved = (id: string): Promise<void> =>
  changeSaved((list) => list.filter((s) => s.id !== id), { method: 'DELETE', path: `${SAVED_PATH}/${id}` });

/** Refaire une séance gardée : ses machines dans l'ordre, chacune avec sa cible (Plus, Pareil, Moins). */
export async function startSavedWorkout(saved: SavedWorkout, choix: RefaireChoix): Promise<LocalWorkout> {
  const workout = await startWorkout({ name: insecables(saved.name), muscles: [] }, saved.id);
  for (const e of saved.exercises) {
    await addExercise({ id: e.exerciseId, name: e.name, kind: e.kind, picto: e.picto }, cible(e, choix) ?? undefined);
  }
  return workout;
}

/** Séance du jour, telle que la garder : ses machines, avec la meilleure série faite aujourd'hui. */
export function savedFromWorkout(workout: LocalWorkout): SavedExercise[] {
  return workout.exercises.map((e) => {
    const work = e.sets.filter((s) => !s.isWarmup);
    const best = work.reduce<(typeof work)[number] | undefined>(
      (a, b) => (!a || (b.weightKg ?? 0) > (a.weightKg ?? 0) || ((b.weightKg ?? 0) === (a.weightKg ?? 0) && b.reps > a.reps) ? b : a),
      undefined,
    );
    return { exerciseId: e.exerciseId, name: e.name, kind: e.kind, picto: e.picto ?? null, last: best ? { weightKg: best.weightKg, reps: best.reps } : null, stepKg: null };
  });
}
