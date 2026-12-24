import { sql } from 'drizzle-orm';
import { PORTION_SLUGS } from '../catalog/reference.js';
import {
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

const createdAt = () => timestamp('created_at', { withTimezone: true }).notNull().defaultNow();

export const exerciseKind = pgEnum('exercise_kind', ['weighted', 'bodyweight']);
/** Type de séries choisi au début d'une machine (facultatif) : il règle la charge proposée (ticket 14). */
export const SET_SCHEMES = ['progressif', 'constant', 'degressif'] as const;
export const setScheme = pgEnum('set_scheme', SET_SCHEMES);
export const muscleRole = pgEnum('muscle_role', ['primary', 'secondary']);
export const musclePortion = pgEnum('muscle_portion', PORTION_SLUGS);
export const THEMES = ['system', 'light', 'dark'] as const;
export const themePreference = pgEnum('theme_preference', THEMES);
/** Repos avant de reproposer un groupe (section 5) : réglable dans le profil. */
export const REST_HOURS_DEFAULT = 48;
export const REST_HOURS_MAX = 168;
/** Réponses de /bienvenue (ticket 15), toutes facultatives. Elles règlent R1, R4 et le nombre de machines. */
export const GOALS = ['muscle', 'strength', 'fat_loss', 'fitness'] as const;
export const goal = pgEnum('goal', GOALS);
export const INTENSITIES = ['light', 'normal', 'hard'] as const;
export const intensity = pgEnum('intensity', INTENSITIES);
export const LEVELS = ['beginner', 'intermediate', 'advanced'] as const;
export const trainingLevel = pgEnum('training_level', LEVELS);
/** Bornes vérifiées par l'API et par la base : une faute de frappe (1780 cm, 7,8 kg) est refusée. */
export const HEIGHT_CM = { min: 100, max: 250 } as const;
export const WEIGHT_KG = { min: 20, max: 300 } as const;

export const users = pgTable(
  'users',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    email: text('email').notNull(),
    passwordHash: text('password_hash').notNull(),
    theme: themePreference('theme').notNull().default('system'),
    restHours: integer('rest_hours').notNull().default(REST_HOURS_DEFAULT),
    goal: goal('goal'),
    intensity: intensity('intensity'),
    level: trainingLevel('level'),
    heightCm: integer('height_cm'),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex('users_email_lower_idx').on(sql`lower(${t.email})`),
    check('users_rest_hours_range', sql`${t.restHours} between 0 and ${sql.raw(String(REST_HOURS_MAX))}`),
    check('users_height_range', sql`${t.heightCm} is null or ${t.heightCm} between ${sql.raw(String(HEIGHT_CM.min))} and ${sql.raw(String(HEIGHT_CM.max))}`),
  ],
);

/** Poids du corps, une mesure datée par saisie (ticket 15). Table à part : effacée avec le compte. */
export const bodyWeights = pgTable(
  'body_weights',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    measuredOn: date('measured_on', { mode: 'string' }).notNull(),
    weightKg: numeric('weight_kg', { precision: 4, scale: 1, mode: 'number' }).notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    index('body_weights_user_idx').on(t.userId, t.measuredOn),
    check('body_weights_range', sql`${t.weightKg} between ${sql.raw(String(WEIGHT_KG.min))} and ${sql.raw(String(WEIGHT_KG.max))}`),
  ],
);

export const muscleGroups = pgTable('muscle_groups', {
  id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
  // Code stable (chest, lats…) : le front s'en sert pour colorier le corps.
  slug: text('slug').notNull().unique(),
  name: text('name').notNull(),
  sortOrder: integer('sort_order').notNull().default(0),
});

export const exercises = pgTable(
  'exercises',
  {
    id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
    // Nom d'origine (anglais pour le catalogue importé, saisi par l'utilisateur pour une machine perso).
    name: text('name').notNull(),
    // Traduction française, null si pas encore traduit : affiché à la place de name.
    nameFr: text('name_fr'),
    // Noms en minuscules sans accents, pour la recherche (voir catalog/search.ts).
    search: text('search').notNull().default(''),
    // Code du matériel (barbell, machine…), libellé français dans catalog/equipment.ts.
    equipment: text('equipment'),
    kind: exerciseKind('kind').notNull().default('weighted'),
    imageUrl: text('image_url'),
    // Identifiant dans la source importée (free-exercise-db), null pour une machine perso.
    source: text('source'),
    sourceId: text('source_id'),
    // null = catalogue commun, sinon machine créée par un utilisateur.
    ownerId: uuid('owner_id').references(() => users.id, { onDelete: 'cascade' }),
    createdAt: createdAt(),
  },
  (t) => [
    index('exercises_owner_idx').on(t.ownerId),
    uniqueIndex('exercises_source_idx').on(t.source, t.sourceId),
  ],
);

export const exerciseMuscles = pgTable(
  'exercise_muscles',
  {
    exerciseId: integer('exercise_id')
      .notNull()
      .references(() => exercises.id, { onDelete: 'cascade' }),
    muscleGroupId: integer('muscle_group_id')
      .notNull()
      .references(() => muscleGroups.id, { onDelete: 'restrict' }),
    role: muscleRole('role').notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.exerciseId, t.muscleGroupId] }),
    index('exercise_muscles_group_idx').on(t.muscleGroupId),
  ],
);

/** Faisceaux travaillés (épaule avant, dos en largeur…), en plus des groupes de exercise_muscles. */
export const exercisePortions = pgTable(
  'exercise_portions',
  {
    exerciseId: integer('exercise_id')
      .notNull()
      .references(() => exercises.id, { onDelete: 'cascade' }),
    portion: musclePortion('portion').notNull(),
    role: muscleRole('role').notNull(),
  },
  (t) => [primaryKey({ columns: [t.exerciseId, t.portion] })],
);

/** Cran au plus : au-delà, ce n'est plus un cran de machine (même borne que les charges). */
export const INCREMENT_MAX_KG = 100;

/**
 * Réglages d'une machine propres à un compte : le cran (plus petit écart de charge possible), réglé
 * sur la fiche, facultatif. Il passe avant le cran déduit de l'historique (guide, décision 3).
 */
export const exerciseSettings = pgTable(
  'exercise_settings',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    exerciseId: integer('exercise_id')
      .notNull()
      .references(() => exercises.id, { onDelete: 'cascade' }),
    incrementKg: numeric('increment_kg', { precision: 6, scale: 2, mode: 'number' }).notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.exerciseId] }),
    index('exercise_settings_exercise_idx').on(t.exerciseId),
    check('exercise_settings_increment_positive', sql`${t.incrementKg} > 0`),
  ],
);

/** Limites de « Mes séances » (nom affiché, machines par séance gardée). */
export const SAVED_NAME_MAX = 60;
export const SAVED_EXERCISES_MAX = 20;

/**
 * Mes séances : séance gardée pour la refaire (nom, favori, machines dans l'ordre). Identifiant
 * créé par le téléphone, comme les séances : la création se rejoue hors ligne sans doublon.
 */
export const savedWorkouts = pgTable(
  'saved_workouts',
  {
    id: uuid('id').primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    isFavorite: boolean('is_favorite').notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [index('saved_workouts_user_idx').on(t.userId)],
);

export const savedWorkoutExercises = pgTable(
  'saved_workout_exercises',
  {
    savedWorkoutId: uuid('saved_workout_id')
      .notNull()
      .references(() => savedWorkouts.id, { onDelete: 'cascade' }),
    position: integer('position').notNull(),
    // Une machine perso supprimée avec son compte sort de la séance gardée (rien d'historique ici).
    exerciseId: integer('exercise_id')
      .notNull()
      .references(() => exercises.id, { onDelete: 'cascade' }),
  },
  (t) => [primaryKey({ columns: [t.savedWorkoutId, t.position] }), index('saved_workout_exercises_exercise_idx').on(t.exerciseId)],
);

export const workouts = pgTable(
  'workouts',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    startedAt: timestamp('started_at', { withTimezone: true }).notNull().defaultNow(),
    finishedAt: timestamp('finished_at', { withTimezone: true }),
    note: text('note'),
    // Séance gardée d'où elle vient (refaite ou gardée après coup) : date et scores de « la dernière fois ».
    savedWorkoutId: uuid('saved_workout_id').references(() => savedWorkouts.id, { onDelete: 'set null' }),
  },
  (t) => [
    index('workouts_user_started_idx').on(t.userId, t.startedAt),
    index('workouts_saved_idx').on(t.savedWorkoutId),
    // Une seule séance en cours par compte.
    uniqueIndex('workouts_one_active_idx').on(t.userId).where(sql`${t.finishedAt} is null`),
    check('workouts_finished_after_start', sql`${t.finishedAt} is null or ${t.finishedAt} >= ${t.startedAt}`),
  ],
);

export const workoutExercises = pgTable(
  'workout_exercises',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    workoutId: uuid('workout_id')
      .notNull()
      .references(() => workouts.id, { onDelete: 'cascade' }),
    // restrict protège l'historique. Conséquence : un simple DELETE sur users échoue si
    // l'utilisateur a utilisé ses machines perso ; passer par deleteUser (src/auth/users.ts).
    exerciseId: integer('exercise_id')
      .notNull()
      .references(() => exercises.id, { onDelete: 'restrict' }),
    position: integer('position').notNull(),
    // null = rien choisi : la charge proposée reste celle de la dernière fois.
    setScheme: setScheme('set_scheme'),
  },
  (t) => [
    uniqueIndex('workout_exercises_position_idx').on(t.workoutId, t.position),
    index('workout_exercises_exercise_idx').on(t.exerciseId),
  ],
);

/** Baisse sans repos (drop set) : palier ajouté à la série, après sa première partie. */
export interface SetDrop {
  weightKg: number | null;
  reps: number;
}
/** Paliers par série au plus (le guide parle d'un ou deux, R10). */
export const DROPS_MAX = 5;

export const sets = pgTable(
  'sets',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    workoutExerciseId: uuid('workout_exercise_id')
      .notNull()
      .references(() => workoutExercises.id, { onDelete: 'cascade' }),
    position: integer('position').notNull(),
    weightKg: numeric('weight_kg', { precision: 6, scale: 2, mode: 'number' }),
    reps: integer('reps').notNull(),
    isWarmup: boolean('is_warmup').notNull().default(false),
    isValidated: boolean('is_validated').notNull().default(false),
    // Drop set : paliers suivants, sans repos. weight_kg et reps restent le 1er palier, seul compté
    // pour le PR, le 1RM et la dernière fois (R10 du guide). Une série au compte, paliers compris.
    drops: jsonb('drops').$type<SetDrop[]>().notNull().default([]),
    // Heure de la série sur le téléphone (corrigée si dans le futur) : sert à clore une séance oubliée.
    performedAt: timestamp('performed_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('sets_position_idx').on(t.workoutExerciseId, t.position),
    check('sets_reps_positive', sql`${t.reps} > 0`),
    check('sets_weight_non_negative', sql`${t.weightKg} is null or ${t.weightKg} >= 0`),
  ],
);

// Session de connexion : seul le hash SHA-256 du jeton est stocké, le jeton reste dans le cookie.
export const sessions = pgTable(
  'sessions',
  {
    tokenHash: text('token_hash').primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    createdAt: createdAt(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  },
  (t) => [index('sessions_user_idx').on(t.userId), index('sessions_expires_idx').on(t.expiresAt)],
);
