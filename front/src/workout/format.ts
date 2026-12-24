import type { ExerciseKind, SetValues } from '../api';

const number = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 });

export const formatKg = (kg: number) => `${number.format(kg)} kg`;

/**
 * « 62,5 kg × 8 » ; au poids du corps « 20 reps », ou « Poids du corps + 5 kg × 8 » avec un
 * lest. Jamais « 0 kg » au poids du corps : 0 ou null = sans lest.
 */
export function formatSet({ weightKg, reps }: SetValues, kind: ExerciseKind): string {
  if (kind === 'bodyweight') return weightKg ? `Poids du corps + ${formatKg(weightKg)} × ${reps}` : `${reps} reps`;
  return weightKg === null ? `${reps} reps` : `${formatKg(weightKg)} × ${reps}`;
}

export const formatDay = (iso: string) => new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });

/** Texte saisi par l'utilisateur (nom de séance) : espace insécable avant « ? », « ! », « : », « ; », comme le reste de l'app. */
export const insecables = (text: string) => text.replace(/ ([?!:;])/g, '\u00a0$1');
