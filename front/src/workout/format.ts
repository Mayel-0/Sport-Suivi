import type { SetValues } from '../api';

const number = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 });

export const formatKg = (kg: number) => `${number.format(kg)} kg`;

/** « 62,5 kg × 8 », ou « 20 reps » au poids du corps. */
export const formatSet = ({ weightKg, reps }: SetValues) => (weightKg === null ? `${reps} reps` : `${formatKg(weightKg)} × ${reps}`);

export const formatDay = (iso: string) => new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
