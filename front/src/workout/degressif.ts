import type { DoneSet, ExerciseKind, SetValues } from '../api';

/** Baisse habituelle d'un drop set : 20 à 25 % (Sodal-2023, guide section 2). On part de 20 %. */
const BAISSE_PART = 0.2;
/** Sans cran connu sur la machine : arrondi au demi-kilo, la précision des champs. */
const ARRONDI_SANS_CRAN_KG = 0.5;
/** Même limite que le serveur (DROPS_MAX). */
export const BAISSES_MAX = 5;

const arrondiBas = (kg: number, cran: number) => Math.floor(kg / cran + 1e-9) * cran;

/** Charge du dernier palier de la série : c'est de là que part la baisse suivante. */
export const dernierPalier = (set: DoneSet): SetValues => set.drops?.at(-1) ?? set;

/** Une série peut-elle encore baisser ? Il faut une charge (ou un lest) et de la place pour un palier. */
export const peutBaisser = (set: DoneSet) => (dernierPalier(set).weightKg ?? 0) > 0 && (set.drops?.length ?? 0) < BAISSES_MAX;

/**
 * Baisse proposée : 20 % sous le dernier palier, arrondie au cran inférieur de la machine (le plus
 * prudent, comme R2), toujours au moins un cran plus bas. Au poids du corps, 0 kg = sans lest (null).
 * Répétitions : celles de la même baisse la dernière fois, sinon aucune (l'utilisateur les saisit).
 */
export function proposerBaisse(set: DoneSet, kind: ExerciseKind, stepKg: number | null | undefined, laDerniereFois?: SetValues): { weightKg: number | null; reps: number | null } {
  const base = dernierPalier(set).weightKg ?? 0;
  const cran = stepKg && stepKg > 0 ? stepKg : ARRONDI_SANS_CRAN_KG;
  const propose = Math.min(arrondiBas(base * (1 - BAISSE_PART), cran), base - cran);
  const kg = Math.max(0, Math.round(propose * 100) / 100);
  return { weightKg: kind === 'bodyweight' && kg === 0 ? null : kg, reps: laDerniereFois?.reps ?? null };
}
