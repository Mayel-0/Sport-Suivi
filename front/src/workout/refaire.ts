import type { SavedExercise, SetValues } from '../api';

/** Refaire une séance gardée par rapport à la dernière fois. */
export type RefaireChoix = 'moins' | 'pareil' | 'plus';

/** Au-delà de 10 % de la charge, un cran est trop gros : on joue sur les répétitions (R2 du guide, ACSM-2009). */
const CRAN_MAX_PART = 0.1;

const kg = (n: number) => `${String(Math.round(n * 100) / 100).replace('.', ',')}\u00a0kg`;

export const NOTE_REFAIRE: Record<RefaireChoix, string> = {
  plus: 'Plus\u00a0: un cran de charge quand il fait 10\u00a0% de la charge ou moins, sinon une répétition de plus. Au poids du corps, une répétition de plus.',
  pareil: 'Les mêmes charges et répétitions que la dernière fois.',
  moins: 'Moins\u00a0: un cran de charge en moins quand il fait 10\u00a0% de la charge ou moins, sinon une répétition de moins.',
};

/**
 * Cible d'une machine. « Plus » suit R2 du guide d'entraînement (un cran si ≤ 10 % de la charge, sinon
 * + 1 répétition), sans sa condition de répétitions : c'est l'utilisateur qui choisit de monter. Le cran
 * est le plus petit écart déjà saisi sur la machine ; sans lui, pas de hausse de charge. Au poids du
 * corps (ou sans charge), seules les répétitions bougent. `change` dit toujours ce qui change.
 */
export function cible(exercise: Pick<SavedExercise, 'kind' | 'last' | 'stepKg'>, choix: RefaireChoix): (SetValues & { change: string }) | null {
  const { last, stepKg } = exercise;
  if (!last) return null;
  if (choix === 'pareil') return { ...last, change: 'pareil' };
  const sens = choix === 'plus' ? 1 : -1;
  const charge = exercise.kind === 'weighted' && last.weightKg !== null && last.weightKg > 0 ? last.weightKg : null;
  if (charge !== null && stepKg !== null && stepKg <= charge * CRAN_MAX_PART) {
    return { weightKg: Math.max(0, charge + sens * stepKg), reps: last.reps, change: `${sens > 0 ? '+' : '−'}${kg(stepKg)}` };
  }
  if (sens < 0 && last.reps <= 1) return { ...last, change: 'pareil' };
  return { ...last, reps: last.reps + sens, change: sens > 0 ? '+1\u00a0rep' : '−1\u00a0rep' };
}
