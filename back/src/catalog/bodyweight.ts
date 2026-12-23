/**
 * Exercices au poids du corps rangés par free-exercise-db en matériel « other » ou
 * « exercise ball » (relus un par un, MAEL-475). Le corps est la charge ; un lest facultatif
 * se saisit en kg (« Poids du corps + 5 kg × 8 »). Liste utilisée par l'import et par la
 * migration 0006, qui corrige les bases déjà importées.
 *
 * Restent « charge » : strongman, traîneaux, disques, chaînes, cordes ondulatoires, machine
 * à mollets (Donkey_Calf_Raises), Weighted_Ball_Side_Bend (haltère).
 * À part : Band_Assisted_Pull-Up. L'aide retire du poids (plus d'aide = plus facile), ce
 * n'est ni une charge ni un lest : traitement à décider, il reste « charge » d'ici là.
 */
export const BODYWEIGHT_SOURCE_IDS: ReadonlySet<string> = new Set([
  // Tractions, dips, pompes, rowing inversé
  'Dips_-_Chest_Version',
  'Parallel_Bar_Dip',
  'Ring_Dips',
  'Weighted_Bench_Dip',
  'Gironda_Sternum_Chins',
  'Mixed_Grip_Chin',
  'One_Arm_Chin-Up',
  'Side_To_Side_Chins',
  'Rocky_Pull-Ups_Pulldowns',
  'Weighted_Pull_Ups',
  'Muscle_Up',
  'Kipping_Muscle_Up',
  'Rope_Climb',
  'London_Bridges',
  'Bodyweight_Mid_Row',
  'Inverted_Row',
  'Inverted_Row_with_Straps',
  'Suspended_Row',
  'Suspended_Push-Up',
  'Push-Ups_With_Feet_On_An_Exercise_Ball',
  // Gainage, abdos, lombaires
  'Ab_Roller',
  'Suspended_Fallout',
  'Suspended_Reverse_Crunch',
  'Knee_Hip_Raise_On_Parallel_Bars',
  'Otis-Up',
  'Crunch_-_Legs_On_Exercise_Ball',
  'Exercise_Ball_Crunch',
  'Exercise_Ball_Pull-In',
  'Hyperextensions_Back_Extensions',
  'Weighted_Ball_Hyperextension',
  // Jambes, fessiers, équilibre
  'Weighted_Squat',
  'Single-Leg_High_Box_Squat',
  'Suspended_Split_Squat',
  'Platform_Hamstring_Slides',
  'Ball_Leg_Curl',
  'Physioball_Hip_Bridge',
  'Downward_Facing_Balance',
  'Balance_Board',
  // Pliométrie (sauts, bonds, pompes sautées)
  'Bench_Sprint',
  'Box_Jump_Multiple_Response',
  'Box_Skip',
  'Depth_Jump_Leap',
  'Drop_Push',
  'Front_Box_Jump',
  'Front_Cone_Hops_or_hurdle_hops',
  'Hurdle_Hops',
  'Incline_Push-Up_Depth_Jump',
  'Lateral_Box_Jump',
  'Lateral_Cone_Hops',
  'Linear_Depth_Jump',
  'Quick_Leap',
  'Side_Hop-Sprint',
  'Side_to_Side_Box_Shuffle',
  'Single-Cone_Sprint_Drill',
  'Single-Leg_Hop_Progression',
  'Single-Leg_Lateral_Hop',
  'Single-Leg_Stride_Jump',
  'Single_Leg_Push-off',
  'Stride_Jump_Crossover',
]);

export const isBodyweight = (sourceId: string, equipment: string | null) =>
  equipment === 'body_only' || BODYWEIGHT_SOURCE_IDS.has(sourceId);
