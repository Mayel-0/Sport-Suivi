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
] as const;

export type MuscleSlug = (typeof MUSCLE_GROUPS)[number]['slug'];
export const MUSCLE_SLUGS = MUSCLE_GROUPS.map((g) => g.slug) as [MuscleSlug, ...MuscleSlug[]];

/**
 * Muscles de free-exercise-db → nos groupes. « middle back » (rhomboïdes, milieu du dos) part
 * dans le grand dorsal : les tirages y sont classés et c'est là qu'on les cherche. Le cou part
 * dans les trapèzes (8 exercices, pas de zone à part sur le corps).
 */
export const SOURCE_MUSCLES: Record<string, MuscleSlug> = {
  chest: 'chest',
  shoulders: 'shoulders',
  biceps: 'biceps',
  triceps: 'triceps',
  forearms: 'forearms',
  traps: 'traps',
  neck: 'traps',
  lats: 'lats',
  'middle back': 'lats',
  'lower back': 'lower_back',
  abdominals: 'abs',
  glutes: 'glutes',
  quadriceps: 'quads',
  hamstrings: 'hamstrings',
  adductors: 'adductors',
  abductors: 'abductors',
  calves: 'calves',
};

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
