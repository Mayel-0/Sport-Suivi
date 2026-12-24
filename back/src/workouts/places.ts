import type { MuscleSlug, PortionSlug } from '../catalog/reference.js';
import type { SplitSlug } from './suggestion.js';

/**
 * Places d'une séance proposée, par groupe, dans l'ordre (choix produit, voir
 * docs/entrainement/guide.md, section 5) : polyarticulaires d'abord (R8), puis les faisceaux et les
 * muscles du groupe tour à tour. Valable dès 3 machines : l'accueil garde les n premières places.
 *
 * Pour chaque place : d'abord une machine que l'utilisateur fait déjà, sinon la première des
 * exercices courants listés à la main (identifiants free-exercise-db, revus au ticket 11), machines et
 * poulies avant barre libre. Avant-bras et lombaires ne sont jamais proposés d'office : seulement
 * quand l'utilisateur en fait déjà (place sans exercice courant).
 */

/** Ce qu'il faut savoir d'un exercice pour le ranger dans une place. */
export interface PlaceCandidate {
  sourceId?: string | null;
  primaryMuscles: MuscleSlug[];
  /** Faisceaux principaux (vide si non revu). */
  portions?: PortionSlug[];
}

export interface Place {
  /** Raison affichée : « Dos en largeur ». */
  label: string;
  matches: (e: PlaceCandidate) => boolean;
  /** Exercices courants, dans l'ordre de préférence. */
  common: readonly string[];
}

const has = (e: PlaceCandidate, p: PortionSlug) => (e.portions ?? []).includes(p);
const works = (e: PlaceCandidate, ...muscles: MuscleSlug[]) => e.primaryMuscles.some((m) => muscles.includes(m));
/** Machine perso ou exercice non revu : pas de faisceau connu, on se fie au muscle principal. */
const unknownPortions = (e: PlaceCandidate) => !e.portions?.length;
const among = (ids: readonly string[]) => (e: PlaceCandidate) => !!e.sourceId && ids.includes(e.sourceId);

const PRESSES_PECS = ['Machine_Bench_Press', 'Leverage_Chest_Press', 'Smith_Machine_Bench_Press', 'Dumbbell_Bench_Press', 'Barbell_Bench_Press_-_Medium_Grip'];
const INCLINE = ['Incline_Dumbbell_Press', 'Incline_Cable_Flye', 'Barbell_Incline_Bench_Press_-_Medium_Grip'];
const FLYS = ['Butterfly', 'Cable_Crossover', 'Dumbbell_Flyes', 'Incline_Cable_Flye'];
const TRICEPS = ['Triceps_Pushdown', 'Cable_Rope_Overhead_Triceps_Extension', 'Machine_Triceps_Extension', 'Triceps_Pushdown_-_Rope_Attachment', 'Dips_-_Triceps_Version'];
const BICEPS = ['Machine_Bicep_Curl', 'Cable_Hammer_Curls_-_Rope_Attachment', 'Dumbbell_Bicep_Curl', 'Hammer_Curls', 'EZ-Bar_Curl'];
const PULLDOWNS = ['Wide-Grip_Lat_Pulldown', 'Close-Grip_Front_Lat_Pulldown', 'Pullups'];
const ROWS = ['Seated_Cable_Rows', 'Leverage_Iso_Row', 'One-Arm_Dumbbell_Row', 'T-Bar_Row_with_Handle'];
const QUADS_POLY = ['Leg_Press', 'Hack_Squat', 'Smith_Machine_Squat', 'Goblet_Squat', 'Barbell_Full_Squat', 'Front_Squat_Clean_Grip', 'Dumbbell_Squat', 'Dumbbell_Lunges', 'Barbell_Lunge', 'Bodyweight_Squat'];
const SHOULDER_PRESSES = ['Machine_Shoulder_Military_Press', 'Leverage_Shoulder_Press', 'Dumbbell_Shoulder_Press', 'Seated_Barbell_Military_Press', 'Arnold_Dumbbell_Press', 'Barbell_Shoulder_Press', 'Standing_Military_Press'];
const LATERALS = ['Cable_Seated_Lateral_Raise', 'Side_Lateral_Raise', 'One-Arm_Side_Laterals'];
const ABS = ['Cable_Crunch', 'Crunches', 'Hanging_Leg_Raise', 'Plank'];
const REAR = ['Reverse_Machine_Flyes', 'Face_Pull', 'Reverse_Flyes'];

const backWidth = (e: PlaceCandidate) => has(e, 'back_width') || (unknownPortions(e) && works(e, 'lats'));
// Le face pull travaille aussi le dos en épaisseur, mais il va avec l'épaule arrière.
const backThickness = (e: PlaceCandidate) => (has(e, 'back_thickness') && !has(e, 'shoulders_rear')) || (unknownPortions(e) && works(e, 'traps') && works(e, 'lats'));
const biceps = (e: PlaceCandidate) => works(e, 'biceps');
const triceps = (e: PlaceCandidate) => works(e, 'triceps');
const abs = (e: PlaceCandidate) => works(e, 'abs');
const sideDelt = (e: PlaceCandidate) => has(e, 'shoulders_side') && !among(SHOULDER_PRESSES)(e);

export const PLACES: Record<SplitSlug, readonly Place[]> = {
  pull: [
    { label: 'Dos en largeur', matches: backWidth, common: PULLDOWNS },
    { label: 'Dos en épaisseur', matches: backThickness, common: ROWS },
    { label: 'Biceps', matches: biceps, common: BICEPS },
    { label: 'Dos, autre prise', matches: (e) => backWidth(e) || backThickness(e), common: ['Close-Grip_Front_Lat_Pulldown', 'Leverage_High_Row', 'One-Arm_Dumbbell_Row', 'Straight-Arm_Pulldown'] },
    { label: 'Épaule arrière ou trapèzes', matches: (e) => has(e, 'shoulders_rear') || (works(e, 'traps') && !works(e, 'lats')), common: ['Face_Pull', 'Reverse_Machine_Flyes', 'Dumbbell_Shrug'] },
    // Avant-bras et lombaires : seulement s'ils sont déjà faits (aucun exercice courant), sinon place sautée.
    { label: 'Déjà dans tes séances', matches: (e) => works(e, 'forearms', 'lower_back'), common: [] },
    { label: 'Biceps', matches: biceps, common: BICEPS },
  ],
  push: [
    { label: 'Pectoraux milieu', matches: (e) => (has(e, 'chest_middle') && !among(FLYS)(e)) || (unknownPortions(e) && works(e, 'chest')), common: PRESSES_PECS },
    { label: 'Pectoraux haut', matches: (e) => has(e, 'chest_upper'), common: INCLINE },
    { label: 'Triceps', matches: triceps, common: TRICEPS },
    { label: 'Pectoraux bas ou écarté', matches: (e) => has(e, 'chest_lower') || among(FLYS)(e), common: ['Butterfly', 'Cable_Crossover', 'Dips_-_Chest_Version', 'Dumbbell_Flyes'] },
    { label: 'Triceps', matches: triceps, common: TRICEPS },
    { label: 'Pectoraux', matches: (e) => works(e, 'chest'), common: ['Cable_Chest_Press', ...PRESSES_PECS, 'Pushups'] },
  ],
  legs: [
    { label: 'Quadriceps', matches: among(QUADS_POLY), common: QUADS_POLY.slice(0, 5) },
    { label: 'Ischios', matches: (e) => works(e, 'hamstrings'), common: ['Seated_Leg_Curl', 'Lying_Leg_Curls', 'Romanian_Deadlift'] },
    { label: 'Fessiers', matches: (e) => works(e, 'glutes'), common: ['Barbell_Hip_Thrust', 'Barbell_Glute_Bridge', 'Glute_Kickback'] },
    { label: 'Mollets', matches: (e) => works(e, 'calves'), common: ['Seated_Calf_Raise', 'Standing_Calf_Raises', 'Calf_Press_On_The_Leg_Press_Machine'] },
    { label: 'Quadriceps', matches: (e) => works(e, 'quads'), common: ['Leg_Extensions', ...QUADS_POLY.slice(0, 5)] },
    { label: 'Adducteurs ou abducteurs', matches: (e) => works(e, 'adductors', 'abductors'), common: ['Thigh_Adductor', 'Thigh_Abductor'] },
  ],
  shoulders_abs: [
    { label: 'Développé épaules', matches: (e) => among(SHOULDER_PRESSES)(e) || (unknownPortions(e) && works(e, 'shoulders')), common: SHOULDER_PRESSES.slice(0, 4) },
    { label: 'Épaule milieu', matches: sideDelt, common: LATERALS },
    { label: 'Abdominaux', matches: abs, common: ABS },
    { label: 'Épaule arrière', matches: (e) => has(e, 'shoulders_rear'), common: REAR },
    { label: 'Abdominaux', matches: abs, common: ABS },
    { label: 'Épaule milieu', matches: sideDelt, common: LATERALS },
  ],
};

/**
 * Tous les exercices courants, lus d'un coup pour la proposition. Rangés place après place, les quatre
 * groupes tour à tour (tirage vertical, presse pectorale, presse à cuisses, presse à épaules, puis les
 * deuxièmes places…) : c'est aussi l'ordre de l'ajout de machine quand on n'a rien tapé.
 */
export const COMMON_SOURCES: readonly string[] = (() => {
  const groups = Object.values(PLACES);
  const depth = Math.max(...groups.map((g) => g.length));
  const ranked = Array.from({ length: depth }, (_, i) => groups.flatMap((g) => g[i]?.common ?? [])).flat();
  return [...new Set(ranked)];
})();
