// Données de référence du catalogue : groupes musculaires et matériel, avec leur traduction.

/** Groupes assez fins pour colorier un corps de face et de dos. L'ordre est celui d'affichage. */
export const MUSCLE_GROUPS = [
  { slug: 'chest', name: 'Pectoraux' },
  { slug: 'shoulders', name: 'Épaules' },
  { slug: 'biceps', name: 'Biceps' },
  { slug: 'triceps', name: 'Triceps' },
  { slug: 'forearms', name: 'Avant-bras' },
  { slug: 'traps', name: 'Trapèzes' },
  { slug: 'lats', name: 'Grand dorsal' },
  { slug: 'lower_back', name: 'Lombaires' },
  { slug: 'abs', name: 'Abdominaux' },
  { slug: 'glutes', name: 'Fessiers' },
  { slug: 'quads', name: 'Quadriceps' },
  { slug: 'hamstrings', name: 'Ischio-jambiers' },
  { slug: 'adductors', name: 'Adducteurs' },
  { slug: 'abductors', name: 'Abducteurs' },
  { slug: 'calves', name: 'Mollets' },
  { slug: 'neck', name: 'Cou' },
] as const;

export type MuscleSlug = (typeof MUSCLE_GROUPS)[number]['slug'];
export const MUSCLE_SLUGS = MUSCLE_GROUPS.map((g) => g.slug) as [MuscleSlug, ...MuscleSlug[]];

/**
 * Muscles de free-exercise-db → nos groupes, revus en MAEL-475 (docs/muscles.md) :
 * - « middle back » = rhomboïdes et trapèze moyen, qui rapprochent les omoplates. Le grand
 *   dorsal, lui, ramène le bras. Ce n'est donc pas le même muscle : « middle back » part dans
 *   les trapèzes, la zone visible au milieu du dos (les rhomboïdes sont dessous).
 * - « neck » : groupe Cou à part. Les exercices de nuque ne travaillent pas que les trapèzes.
 * Les exercices revus un par un (catalog/muscles-revus.ts) passent avant cette table.
 */
export const SOURCE_MUSCLES: Record<string, MuscleSlug> = {
  chest: 'chest',
  shoulders: 'shoulders',
  biceps: 'biceps',
  triceps: 'triceps',
  forearms: 'forearms',
  traps: 'traps',
  neck: 'neck',
  lats: 'lats',
  'middle back': 'traps',
  'lower back': 'lower_back',
  abdominals: 'abs',
  glutes: 'glutes',
  quadriceps: 'quads',
  hamstrings: 'hamstrings',
  adductors: 'adductors',
  abductors: 'abductors',
  calves: 'calves',
};

/**
 * Faisceaux : parties d'un groupe qui ne font pas le même mouvement (atlas musculaire de
 * l'université de Washington, docs/muscles.md). Servent à varier la proposition ; le corps
 * 2D/3D reste colorié par groupe.
 */
export const PORTIONS = [
  { slug: 'chest_upper', group: 'chest', name: 'Pectoraux haut' },
  { slug: 'chest_middle', group: 'chest', name: 'Pectoraux milieu' },
  { slug: 'chest_lower', group: 'chest', name: 'Pectoraux bas' },
  { slug: 'shoulders_front', group: 'shoulders', name: 'Épaule avant' },
  { slug: 'shoulders_side', group: 'shoulders', name: 'Épaule milieu' },
  { slug: 'shoulders_rear', group: 'shoulders', name: 'Épaule arrière' },
  { slug: 'back_width', group: 'lats', name: 'Dos en largeur' },
  { slug: 'back_thickness', group: 'traps', name: 'Dos en épaisseur' },
] as const satisfies readonly { slug: string; group: MuscleSlug; name: string }[];

export type PortionSlug = (typeof PORTIONS)[number]['slug'];
export const PORTION_SLUGS = PORTIONS.map((p) => p.slug) as [PortionSlug, ...PortionSlug[]];

export const EQUIPMENT = {
  machine: 'Machine',
  cable: 'Poulie',
  barbell: 'Barre',
  dumbbell: 'Haltères',
  ez_bar: 'Barre EZ',
  kettlebell: 'Kettlebell',
  body_only: 'Poids du corps',
  bands: 'Élastiques',
  medicine_ball: 'Médecine-ball',
  exercise_ball: 'Swiss ball',
  foam_roll: 'Rouleau de massage',
  other: 'Autre',
} as const;

export type EquipmentCode = keyof typeof EQUIPMENT;
export const EQUIPMENT_CODES = Object.keys(EQUIPMENT) as [EquipmentCode, ...EquipmentCode[]];

export const SOURCE_EQUIPMENT: Record<string, EquipmentCode> = {
  machine: 'machine',
  cable: 'cable',
  barbell: 'barbell',
  dumbbell: 'dumbbell',
  'e-z curl bar': 'ez_bar',
  kettlebells: 'kettlebell',
  'body only': 'body_only',
  bands: 'bands',
  'medicine ball': 'medicine_ball',
  'exercise ball': 'exercise_ball',
  'foam roll': 'foam_roll',
  other: 'other',
};

export const equipmentName = (code: string | null) =>
  code && code in EQUIPMENT ? EQUIPMENT[code as EquipmentCode] : null;
