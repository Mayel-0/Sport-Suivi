import type { ExerciseKind, SetValues } from '../api';
import type { LocalExercise } from './store';

/** Même règle que le serveur (back/src/workouts/stats.ts), pour signaler un PR sans réseau. */
export function isBetter(kind: ExerciseKind, a: SetValues, b: SetValues): boolean {
  if (kind === 'bodyweight') return a.reps > b.reps;
  const wa = a.weightKg ?? 0;
  const wb = b.weightKg ?? 0;
  return wa > wb || (wa === wb && a.reps > b.reps);
}

/**
 * Ids des séries qui battent le record du moment : PR d'avant la séance, puis séries déjà
 * faites. Rien n'est signalé tant que le PR d'avant n'est pas connu (exercice ajouté hors ligne).
 */
export function prSetIds({ kind, sets, previous }: LocalExercise): Set<string> {
  const beaten = new Set<string>();
  if (!previous) return beaten;
  let best: SetValues | null = previous.pr;
  for (const set of sets) {
    if (set.isWarmup) continue;
    if (best && isBetter(kind, set, best)) beaten.add(set.id);
    if (!best || isBetter(kind, set, best)) best = set;
  }
  return beaten;
}

/** Valeurs proposées pour la prochaine série : la précédente de la séance, sinon la dernière fois. */
export function nextSetDefaults({ sets, previous }: LocalExercise): SetValues | null {
  const lastHere = sets.at(-1);
  if (lastHere) return { weightKg: lastHere.weightKg, reps: lastHere.reps };
  return previous?.last?.sets[0] ?? null;
}
