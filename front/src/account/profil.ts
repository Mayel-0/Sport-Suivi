import type { Goal, Intensity, Level, Me } from '../api';

/**
 * Réponses de /bienvenue (ticket 15) et leurs effets. Les fourchettes viennent de la règle R1 de
 * docs/entrainement/guide.md (section 1, ACSM-2009) ; sans réponse, 8 à 12 reste.
 */

export const GOAL_OPTIONS: { value: Goal; label: string }[] = [
  { value: 'muscle', label: 'Prendre du muscle' },
  { value: 'strength', label: 'Gagner en force' },
  { value: 'fat_loss', label: 'Perdre du gras' },
  { value: 'fitness', label: 'Rester en forme' },
];

export const INTENSITY_OPTIONS: { value: Intensity; label: string; machines: number }[] = [
  { value: 'light', label: 'Douce', machines: 3 },
  { value: 'normal', label: 'Normale', machines: 4 },
  { value: 'hard', label: 'Soutenue', machines: 5 },
];

/** Définitions de l'ACSM-2009 (guide, section 1), en une phrase chacune. */
export const LEVEL_OPTIONS: { value: Level; label: string; situe: string }[] = [
  { value: 'beginner', label: 'Débutant', situe: 'jamais pratiqué, ou des années d’arrêt' },
  { value: 'intermediate', label: 'Intermédiaire', situe: 'environ 6 mois réguliers' },
  { value: 'advanced', label: 'Avancé', situe: 'plusieurs années' },
];

/** R12 du guide : phrase fixe, à l'inscription et dans le profil. */
export const PHRASE_LIMITES =
  'Les conseils de l’app s’adressent aux adultes en bonne santé. En cas de douleur ou de reprise après une blessure, demande l’avis d’un professionnel de santé.';

export interface Fourchette {
  bas: number;
  haut: number;
}

/** 8 à 12 RM : débutant, tous objectifs, et réponse absente (ACSM-2009). */
export const FOURCHETTE_DEFAUT: Fourchette = { bas: 8, haut: 12 };

type Profil = Partial<Pick<Me, 'goal' | 'level'>> | null | undefined;

/**
 * R1 : débutant 8-12 ; force 1-6 pour un intermédiaire ou plus, sinon 8-12 ; masse 6-12.
 * « Perdre du gras » et « Rester en forme » n'ont pas de fourchette propre dans le guide : 8-12.
 */
export function fourchetteDe(profil: Profil): Fourchette {
  const level = profil?.level;
  if (level === 'beginner') return FOURCHETTE_DEFAUT;
  if (profil?.goal === 'strength') return level === 'intermediate' || level === 'advanced' ? { bas: 1, haut: 6 } : FOURCHETTE_DEFAUT;
  if (profil?.goal === 'muscle') return { bas: 6, haut: 12 };
  return FOURCHETTE_DEFAUT;
}

/** R4 : un débutant déclaré n'est pas poussé vers son PR. Niveau non déclaré : pas d'exclusion. */
export const debutantDeclare = (profil: Profil): boolean => profil?.level === 'beginner';

/** Nombre de machines proposé par défaut selon l'intensité, null sans réponse. */
export function machinesSelon(intensity: Intensity | null | undefined): number | null {
  return INTENSITY_OPTIONS.find((o) => o.value === intensity)?.machines ?? null;
}

export const labelOf = <T extends string>(options: { value: T; label: string }[], value: T | null | undefined): string | undefined =>
  options.find((o) => o.value === value)?.label;

/** « 80,5 kg » : virgule française, une décimale au plus. */
export const formatPoids = (kg: number): string => `${kg.toLocaleString('fr-FR', { maximumFractionDigits: 1 })}\u00a0kg`;

/** Lit une saisie « 80,5 » ou « 80.5 » ; null si vide, NaN si illisible. */
export function lireNombre(text: string): number | null {
  const clean = text.trim().replace(',', '.');
  if (!clean) return null;
  return /^\d+(\.\d+)?$/.test(clean) ? Number(clean) : Number.NaN;
}

/** Bornes de l'API (back/src/db/schema.ts) : vérifiées avant l'envoi pour dire tout de suite ce qui cloche. */
export const HEIGHT_CM = { min: 100, max: 250 } as const;
export const WEIGHT_KG = { min: 20, max: 300 } as const;
