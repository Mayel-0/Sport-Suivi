// Libellés courts des maquettes de Léa (codes de back/src/catalog/reference.ts).

/** Noms courts de la maquette, sinon le nom du catalogue. */
export const NOM_COURT: Record<string, string> = {
  chest: 'Pecs', shoulders: 'Épaules', biceps: 'Biceps', triceps: 'Triceps', forearms: 'Avant-bras', traps: 'Trapèzes',
  lats: 'Grand dorsal', lower_back: 'Lombaires', abs: 'Abdos', glutes: 'Fessiers', quads: 'Quadriceps', hamstrings: 'Ischios',
  adductors: 'Adducteurs', abductors: 'Abducteurs', calves: 'Mollets', neck: 'Cou',
};
/** Matériel le plus courant en salle (codes de back/src/catalog/reference.ts). */
export const MATERIEL = [
  ['machine', 'Machine'],
  ['dumbbell', 'Haltères'],
  ['barbell', 'Barre'],
  ['cable', 'Poulie'],
  ['body_only', 'Poids du corps'],
] as const;

