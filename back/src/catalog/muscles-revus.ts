import type { MuscleSlug, PortionSlug } from './reference.js';

/**
 * Muscles revus un par un (MAEL-475) : les 103 exercices traduits et les machines. Ils
 * remplacent ceux de free-exercise-db à l'import. Tableau avant / après et sources :
 * docs/muscles.md.
 *
 * Source : atlas musculaire de l'université de Washington, département de radiologie
 * (https://rad.uw.edu/muscle-atlas/), action de chaque muscle. Un exercice est rangé selon le
 * mouvement qu'il fait faire à l'articulation : lever le bras devant (flexion) = épaule avant
 * et pectoraux haut, ramener le bras le long du corps (extension) = grand dorsal, épaule
 * arrière et pectoraux bas, écarter le bras (abduction) = épaule milieu, rapprocher les
 * omoplates (rétraction) = rhomboïdes et trapèze moyen (dos en épaisseur).
 *
 * `aVerifier` : ce que la source ne permet pas de trancher. Le classement d'origine est gardé,
 * rien n'est inventé.
 */
export interface Revue {
  /** Absents : les muscles de free-exercise-db sont gardés (relus, rien à changer ou doute). */
  primary?: MuscleSlug[];
  secondary?: MuscleSlug[];
  portions?: PortionSlug[];
  secondaryPortions?: PortionSlug[];
  aVerifier?: string;
}

/** Relu : muscles d'origine gardés. Avec une note, c'est un doute que la source ne tranche pas. */
const garde = (aVerifier?: string): Revue => (aVerifier ? { aVerifier } : {});

const r = (primary: MuscleSlug[], secondary: MuscleSlug[], portions: PortionSlug[] = [], secondaryPortions: PortionSlug[] = [], aVerifier?: string): Revue => ({
  primary,
  secondary,
  portions,
  secondaryPortions,
  ...(aVerifier ? { aVerifier } : {}),
});

// Pectoraux : chef claviculaire = flexion du bras (haut), chef sterno-costal = extension (milieu, bas).
const DEVELOPPE_PLAT = r(['chest'], ['shoulders', 'triceps'], ['chest_middle'], ['shoulders_front']);
const DEVELOPPE_INCLINE = r(['chest'], ['shoulders', 'triceps'], ['chest_upper'], ['shoulders_front']);
const BAS_DES_PECS =
  'L’atlas sépare deux chefs (claviculaire, sterno-costal), pas un « bas ». Rangé en bas parce que le bras descend vers l’avant (extension, chef sterno-costal).';
const DEVELOPPE_DECLINE = r(['chest'], ['shoulders', 'triceps'], ['chest_lower'], ['shoulders_front'], BAS_DES_PECS);
const ECARTE = r(['chest'], ['shoulders'], ['chest_middle'], ['shoulders_front']);
// Dos : grand dorsal = extension / adduction du bras (largeur) ; rhomboïdes et trapèze moyen = rétraction (épaisseur).
const TIRAGE_VERTICAL = r(['lats'], ['biceps', 'shoulders', 'traps'], ['back_width'], ['shoulders_rear', 'back_thickness']);
const ROWING = r(['lats', 'traps'], ['biceps', 'shoulders'], ['back_thickness'], ['back_width', 'shoulders_rear']);
const BRAS_TENDUS = r(['lats'], [], ['back_width']);
// Épaules : développé = flexion + abduction ; trapèzes haut et bas tournent l'omoplate vers le haut.
const DEVELOPPE_EPAULES = r(['shoulders'], ['triceps', 'traps'], ['shoulders_front'], ['shoulders_side']);
const ELEVATION_LATERALE = r(['shoulders'], ['traps'], ['shoulders_side']);
const OISEAU = r(['shoulders'], ['traps'], ['shoulders_rear'], ['back_thickness']);
const ROWING_MENTON = r(['shoulders', 'traps'], ['biceps'], ['shoulders_side']);
const SHRUG = r(['traps'], ['forearms']);
// Bras
const CURL = garde();
// Brachio-radial (avant-bras) : fléchisseur du coude d'après l'atlas. Son rôle accru en prise neutre n'y est pas écrit.
const CURL_MARTEAU = r(['biceps'], ['forearms']);
const TRICEPS = garde();
const TRICEPS_CHEFS = 'Long chef du triceps : l’atlas ne dit pas quels exercices l’allongent plus. À vérifier.';
const DIPS_TRICEPS = r(['triceps'], ['chest', 'shoulders'], [], ['chest_lower', 'shoulders_front']);
const DEVELOPPE_SERRE = r(['triceps'], ['chest', 'shoulders'], [], ['chest_middle', 'shoulders_front']);
// Jambes : pas de faisceaux, l'atlas ne distingue pas les chefs selon l'exercice.
const SQUAT = garde();
const PRESSE = garde('Mollets à la presse : la cheville bouge peu, rôle à vérifier.');
const FENTE = garde();
// Mollets retirés : ce sont des fléchisseurs plantaires, la cheville ne bouge pas.
const HIP_THRUST = r(['glutes'], ['hamstrings']);
const LEG_CURL = garde();
const MOLLETS = garde();
const SOULEVE_JAMBES_TENDUES = garde();
const ABDOS = garde();
const RELEVE_JAMBES = garde('Surtout les fléchisseurs de hanche (psoas), sans zone sur le corps. À vérifier.');

export const MUSCLES_REVUS: Record<string, Revue> = {
  // Pectoraux
  'Barbell_Bench_Press_-_Medium_Grip': DEVELOPPE_PLAT,
  Dumbbell_Bench_Press: DEVELOPPE_PLAT,
  Smith_Machine_Bench_Press: DEVELOPPE_PLAT,
  Machine_Bench_Press: DEVELOPPE_PLAT,
  Leverage_Chest_Press: DEVELOPPE_PLAT,
  Cable_Chest_Press: DEVELOPPE_PLAT,
  Pushups: r(['chest'], ['shoulders', 'triceps', 'abs'], ['chest_middle'], ['shoulders_front']),
  'Barbell_Incline_Bench_Press_-_Medium_Grip': DEVELOPPE_INCLINE,
  Incline_Dumbbell_Press: DEVELOPPE_INCLINE,
  Leverage_Incline_Chest_Press: DEVELOPPE_INCLINE,
  Smith_Machine_Incline_Bench_Press: DEVELOPPE_INCLINE,
  Decline_Barbell_Bench_Press: DEVELOPPE_DECLINE,
  Decline_Smith_Press: DEVELOPPE_DECLINE,
  Leverage_Decline_Chest_Press: DEVELOPPE_DECLINE,
  Smith_Machine_Decline_Press: DEVELOPPE_DECLINE,
  'Dips_-_Chest_Version': r(['chest'], ['triceps', 'shoulders'], ['chest_lower'], ['shoulders_front'], BAS_DES_PECS),
  Butterfly: ECARTE,
  Dumbbell_Flyes: ECARTE,
  Cable_Crossover: r(['chest'], ['shoulders'], ['chest_middle'], ['shoulders_front'], 'Le faisceau dépend de la hauteur des poulies (haut → bas : pectoraux bas). Rangé au milieu.'),
  Incline_Cable_Flye: r(['chest'], ['shoulders'], ['chest_upper'], ['shoulders_front']),
  // Dos en largeur
  'Wide-Grip_Lat_Pulldown': TIRAGE_VERTICAL,
  'Close-Grip_Front_Lat_Pulldown': TIRAGE_VERTICAL,
  Pullups: TIRAGE_VERTICAL,
  'Chin-Up': r(['lats'], ['biceps', 'forearms', 'shoulders', 'traps'], ['back_width'], ['shoulders_rear', 'back_thickness']),
  'Straight-Arm_Pulldown': BRAS_TENDUS,
  'Rope_Straight-Arm_Pulldown': BRAS_TENDUS,
  // Dos en épaisseur
  Seated_Cable_Rows: ROWING,
  Bent_Over_Barbell_Row: r(['lats', 'traps'], ['biceps', 'shoulders', 'lower_back'], ['back_thickness'], ['back_width', 'shoulders_rear']),
  'Reverse_Grip_Bent-Over_Rows': r(['lats', 'traps'], ['biceps', 'shoulders', 'lower_back'], ['back_thickness'], ['back_width', 'shoulders_rear']),
  'One-Arm_Dumbbell_Row': ROWING,
  'T-Bar_Row_with_Handle': ROWING,
  Leverage_Iso_Row: ROWING,
  'Lying_T-Bar_Row': ROWING,
  Smith_Machine_Bent_Over_Row: ROWING,
  Leverage_High_Row: r(['lats', 'traps'], ['biceps', 'shoulders'], ['back_thickness'], ['back_width', 'shoulders_rear'], 'Tirage incliné vers le bas : part largeur / épaisseur selon l’angle de la machine, à vérifier.'),
  // Lombaires et chaîne arrière
  Hyperextensions_Back_Extensions: garde('Érecteurs du rachis : absents de l’atlas UW consulté.'),
  Barbell_Deadlift: garde(),
  Sumo_Deadlift: garde('Une seule zone principale (ischios) à la source pour un mouvement complet. À vérifier.'),
  Romanian_Deadlift: SOULEVE_JAMBES_TENDUES,
  'Stiff-Legged_Barbell_Deadlift': SOULEVE_JAMBES_TENDUES,
  'Smith_Machine_Stiff-Legged_Deadlift': SOULEVE_JAMBES_TENDUES,
  Leverage_Deadlift: garde(),
  Glute_Ham_Raise: garde(),
  // Grand fessier = principal extenseur de la hanche (atlas) ; mollets retirés (cheville immobile).
  Reverse_Hyperextension: r(['glutes', 'hamstrings'], []),
  // Jambes
  Barbell_Full_Squat: SQUAT,
  Front_Squat_Clean_Grip: SQUAT,
  Smith_Machine_Squat: SQUAT,
  Hack_Squat: SQUAT,
  Narrow_Stance_Hack_Squats: SQUAT,
  Lying_Machine_Squat: SQUAT,
  Chair_Squat: SQUAT,
  Goblet_Squat: SQUAT,
  Dumbbell_Squat: SQUAT,
  Bodyweight_Squat: SQUAT,
  Smith_Machine_Pistol_Squat: SQUAT,
  Leg_Press: PRESSE,
  Narrow_Stance_Leg_Press: PRESSE,
  Smith_Machine_Leg_Press: PRESSE,
  Leg_Extensions: garde(),
  'Single-Leg_Leg_Extension': garde(),
  Lying_Leg_Curls: LEG_CURL,
  Seated_Leg_Curl: LEG_CURL,
  Standing_Leg_Curl: LEG_CURL,
  Dumbbell_Lunges: FENTE,
  Barbell_Lunge: FENTE,
  'Smith_Single-Leg_Split_Squat': FENTE,
  Lunge_Sprint: FENTE,
  Barbell_Hip_Thrust: HIP_THRUST,
  Barbell_Glute_Bridge: HIP_THRUST,
  Glute_Kickback: garde(),
  Thigh_Adductor: garde('Fessiers et ischios en secondaires : l’atlas consulté ne leur donne pas d’adduction. À vérifier.'),
  Thigh_Abductor: garde(),
  Standing_Calf_Raises: MOLLETS,
  Seated_Calf_Raise: garde('Genou fléchi : surtout le soléaire, l’atlas ne compare pas les deux. Pas de faisceau.'),
  Calf_Press_On_The_Leg_Press_Machine: MOLLETS,
  Calf_Press: MOLLETS,
  Smith_Machine_Calf_Raise: MOLLETS,
  Smith_Machine_Reverse_Calf_Raises: garde('Relevé de pointe = tibial antérieur, pas les mollets. Pas de zone sur le corps : à vérifier.'),
  // Épaules et trapèzes
  Barbell_Shoulder_Press: DEVELOPPE_EPAULES,
  Standing_Military_Press: DEVELOPPE_EPAULES,
  Seated_Barbell_Military_Press: DEVELOPPE_EPAULES,
  Dumbbell_Shoulder_Press: DEVELOPPE_EPAULES,
  Machine_Shoulder_Military_Press: DEVELOPPE_EPAULES,
  Leverage_Shoulder_Press: DEVELOPPE_EPAULES,
  Smith_Machine_Overhead_Shoulder_Press: DEVELOPPE_EPAULES,
  Arnold_Dumbbell_Press: r(['shoulders'], ['triceps', 'traps'], ['shoulders_front', 'shoulders_side']),
  Side_Lateral_Raise: ELEVATION_LATERALE,
  'One-Arm_Side_Laterals': ELEVATION_LATERALE,
  Cable_Seated_Lateral_Raise: ELEVATION_LATERALE,
  'Lateral_Raise_-_With_Bands': ELEVATION_LATERALE,
  Front_Dumbbell_Raise: r(['shoulders'], ['chest'], ['shoulders_front'], ['chest_upper']),
  Reverse_Flyes: OISEAU,
  Reverse_Machine_Flyes: OISEAU,
  Face_Pull: r(['shoulders', 'traps'], [], ['shoulders_rear', 'back_thickness']),
  Upright_Barbell_Row: ROWING_MENTON,
  Smith_Machine_Upright_Row: ROWING_MENTON,
  'Smith_Machine_One-Arm_Upright_Row': ROWING_MENTON,
  Barbell_Shrug: SHRUG,
  Dumbbell_Shrug: SHRUG,
  Leverage_Shrug: SHRUG,
  'Calf-Machine_Shoulder_Shrug': SHRUG,
  Smith_Machine_Behind_the_Back_Shrug: SHRUG,
  // Bras
  Barbell_Curl: CURL,
  'EZ-Bar_Curl': CURL,
  Dumbbell_Bicep_Curl: CURL,
  Preacher_Curl: CURL,
  Machine_Preacher_Curls: CURL,
  Concentration_Curls: CURL,
  Machine_Bicep_Curl: CURL,
  Hammer_Curls: CURL_MARTEAU,
  'Cable_Hammer_Curls_-_Rope_Attachment': CURL_MARTEAU,
  Triceps_Pushdown: TRICEPS,
  'Triceps_Pushdown_-_Rope_Attachment': TRICEPS,
  Machine_Triceps_Extension: TRICEPS,
  Lying_Triceps_Press: TRICEPS,
  'EZ-Bar_Skullcrusher': TRICEPS,
  Cable_Rope_Overhead_Triceps_Extension: r(['triceps'], [], [], [], TRICEPS_CHEFS),
  Standing_Dumbbell_Triceps_Extension: r(['triceps'], [], [], [], TRICEPS_CHEFS),
  'Close-Grip_Barbell_Bench_Press': DEVELOPPE_SERRE,
  'Smith_Machine_Close-Grip_Bench_Press': DEVELOPPE_SERRE,
  'Dips_-_Triceps_Version': DIPS_TRICEPS,
  Bench_Dips: DIPS_TRICEPS,
  Dip_Machine: DIPS_TRICEPS,
  'Palms-Down_Wrist_Curl_Over_A_Bench': garde(),
  // Abdominaux
  Crunches: ABDOS,
  Cable_Crunch: ABDOS,
  Ab_Crunch_Machine: ABDOS,
  Kneeling_Cable_Crunch_With_Alternating_Oblique_Twists: ABDOS,
  Plank: garde('Gainage : épaules et lombaires travaillent aussi, la source n’en met aucune. À vérifier.'),
  Air_Bike: ABDOS,
  Russian_Twist: garde('Obliques : pas de zone à part sur le corps. À vérifier.'),
  Hanging_Leg_Raise: RELEVE_JAMBES,
  Flat_Bench_Lying_Leg_Raise: RELEVE_JAMBES,
  Smith_Machine_Hip_Raise: RELEVE_JAMBES,
  Ab_Roller: r(['abs'], ['lats', 'shoulders'], [], [], 'Grand dorsal ajouté : le bras revient le long du corps (extension).'),
  Mountain_Climbers: garde('Quadriceps en principal à la source ; plutôt gainage et fléchisseurs de hanche. À vérifier.'),
  Smith_Machine_Hang_Power_Clean: garde('Mouvement complet, une seule zone principale à la source. À vérifier.'),
};
