/**
 * Pictogramme de Léa (docs/design/pictos.js, MAEL-474) par exercice du catalogue, par identifiant
 * free-exercise-db. Liste fermée, relue à la main : un exercice n'a un picto que si le dessin montre
 * bien son geste et le muscle visé. Sans picto (machine perso, exercice absent) : repli neutre côté
 * front, jamais un dessin faux.
 */
export const PICTO_IDS = [
  'presse-pectorale',
  'ecarte',
  'tirage-vertical',
  'tirage-horizontal',
  'presse-cuisses',
  'leg-extension',
  'poulie-triceps',
  'curl',
  'dips',
  'developpe-couche',
  'developpe-epaules',
  'abdos',
] as const;
export type PictoId = (typeof PICTO_IDS)[number];

const BY_PICTO: Record<PictoId, readonly string[]> = {
  'presse-pectorale': ['Machine_Bench_Press', 'Leverage_Chest_Press'],
  ecarte: ['Butterfly', 'Cable_Crossover'],
  'tirage-vertical': ['Wide-Grip_Lat_Pulldown', 'Close-Grip_Front_Lat_Pulldown'],
  'tirage-horizontal': ['Seated_Cable_Rows', 'Leverage_Iso_Row'],
  'presse-cuisses': ['Leg_Press'],
  'leg-extension': ['Leg_Extensions'],
  'poulie-triceps': ['Triceps_Pushdown', 'Triceps_Pushdown_-_Rope_Attachment'],
  curl: ['Barbell_Curl', 'EZ-Bar_Curl', 'Dumbbell_Bicep_Curl', 'Hammer_Curls'],
  dips: ['Dips_-_Chest_Version'],
  'developpe-couche': ['Barbell_Bench_Press_-_Medium_Grip', 'Dumbbell_Bench_Press', 'Smith_Machine_Bench_Press'],
  'developpe-epaules': ['Machine_Shoulder_Military_Press', 'Leverage_Shoulder_Press', 'Dumbbell_Shoulder_Press', 'Seated_Barbell_Military_Press'],
  abdos: ['Crunches'],
};

const PICTO_BY_SOURCE = new Map<string, PictoId>(
  PICTO_IDS.flatMap((picto) => BY_PICTO[picto].map((sourceId) => [sourceId, picto] as const)),
);

/** Picto d'un exercice du catalogue, null sinon (machine perso, exercice non relu). */
export const pictoOf = (sourceId: string | null): PictoId | null => (sourceId ? (PICTO_BY_SOURCE.get(sourceId) ?? null) : null);
