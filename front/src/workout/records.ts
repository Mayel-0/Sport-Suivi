import type { DoneSet, ExerciseKind, SetValues } from '../api';
import type { LocalExercise, LocalSet } from './store';

/** Même règle que le serveur (back/src/workouts/stats.ts), pour signaler un PR sans réseau. */
export function isBetter(_kind: ExerciseKind, a: SetValues, b: SetValues): boolean {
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

/**
 * Valeurs proposées pour la prochaine série : la dernière série de travail de la séance, sinon
 * la série de même rang la dernière fois, sinon le dernier échauffement fait.
 */
export function nextSetDefaults({ sets, previous, target }: LocalExercise): SetValues | null {
  const work = sets.filter((s) => !s.isWarmup);
  const lastWork = work.at(-1);
  if (lastWork) return { weightKg: lastWork.weightKg, reps: lastWork.reps };
  // Séance refaite : la cible choisie (Plus, Pareil, Moins) avant la dernière fois.
  if (target) return { weightKg: target.weightKg, reps: target.reps };
  // 1er palier seulement : une baisse de la dernière fois ne préremplit rien (R10).
  const lastTime = previous?.last?.sets[0];
  if (lastTime) return { weightKg: lastTime.weightKg, reps: lastTime.reps };
  const warmup = sets.at(-1);
  return warmup ? { weightKg: warmup.weightKg, reps: warmup.reps } : null;
}

/** Série de même rang la dernière fois (« Série 3 la dernière fois : 60 × 7 »). */
export function sameSetLastTime({ previous }: LocalExercise, rank: number): DoneSet | null {
  return previous?.last?.sets[rank - 1] ?? null;
}

/**
 * PR battu par la dernière série de travail, avec le record qu'elle bat : celui d'avant la
 * séance (et sa date) ou une meilleure série plus tôt dans la séance.
 */
export function latestRecord(exercise: LocalExercise): { set: LocalSet; before: SetValues; date: string | null } | null {
  const { kind, sets, previous } = exercise;
  if (!previous?.pr) return null;
  const last = sets.filter((s) => !s.isWarmup).at(-1);
  if (!last || !prSetIds(exercise).has(last.id)) return null;
  let before: SetValues = previous.pr;
  let date: string | null = previous.pr.date;
  for (const set of sets) {
    if (set.id === last.id) break;
    if (!set.isWarmup && isBetter(kind, set, before)) [before, date] = [set, null];
  }
  return { set: last, before, date };
}

/**
 * Série qui atteint la cible de « Refaire » (Plus, Pareil, Moins) : la première série de travail
 * au moins égale à la cible. null sans cible ou tant qu'elle n'est pas atteinte.
 */
export function objectifAtteint({ kind, sets, target }: LocalExercise): LocalSet | null {
  if (!target) return null;
  return sets.find((s) => !s.isWarmup && !isBetter(kind, target, s)) ?? null;
}
