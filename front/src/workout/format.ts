import type { DoneSet, ExerciseKind, SetValues } from '../api';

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

/** Palier d'une baisse : « 15 kg × 2 », au poids du corps « + 5 kg × 2 » ou « 2 reps » sans lest. */
function formatDrop({ weightKg, reps }: SetValues, kind: ExerciseKind): string {
  if (kind === 'bodyweight') return weightKg ? `+ ${formatKg(weightKg)} × ${reps}` : `${reps} reps`;
  return formatSet({ weightKg, reps }, kind);
}

/** Série avec ses baisses (drop set) : « 18 kg × 8 + 15 kg × 2 ». Sans baisse, comme formatSet. */
export function formatSerie(set: DoneSet, kind: ExerciseKind): string {
  return [formatSet(set, kind), ...(set.drops ?? []).map((d) => formatDrop(d, kind))].join(' + ');
}

/** Répétitions de la série, baisses comprises (18 × 8 + 15 × 2 = 10). */
export const totalReps = (set: DoneSet) => set.reps + (set.drops ?? []).reduce((n, d) => n + d.reps, 0);

export const formatDay = (iso: string) => new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });

/** Texte saisi par l'utilisateur (nom de séance) : espace insécable avant « ? », « ! », « : », « ; », comme le reste de l'app. */
export const insecables = (text: string) => text.replace(/ ([?!:;])/g, '\u00a0$1');
