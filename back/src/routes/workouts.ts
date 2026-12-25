import { Router, type Response } from 'express';
import { z } from 'zod';
import { currentUser } from '../auth/middleware.js';
import type { Db } from '../db/client.js';
import { HttpError } from '../errors.js';
import { workoutSuggestion } from '../workouts/suggestion-query.js';
import { DROPS_MAX, REST_HOURS_MAX, SET_SCHEMES } from '../db/schema.js';
import { SPLIT_SLUGS } from '../workouts/suggestion.js';
import { offlinePack } from '../workouts/offline.js';
import * as w from '../workouts/workouts.js';

const PAGE_DEFAULT = 20;
const PAGE_MAX = 100;
const NOTE_MAX = 1000;
const REPS_MAX = 1000;
const WEIGHT_MAX_KG = 1000;
const OLDEST_DATE = new Date('2000-01-01T00:00:00Z');

const uuid = z.uuid();
const exerciseId = z.number().int().positive().max(2_147_483_647);
// Horloge du téléphone en avance : la date est ramenée à maintenant, jamais refusée.
const timestamp = z.iso
  .datetime({ offset: true })
  .transform((s) => new Date(Math.min(new Date(s).getTime(), Date.now())))
  .refine((d) => d >= OLDEST_DATE, 'Date invalide');
const note = z.string().trim().max(NOTE_MAX).nullable();
// Pas de 0,01 kg : 2 décimales au plus (colonne numeric(6, 2)).
const weightKg = z
  .number()
  .min(0)
  .max(WEIGHT_MAX_KG)
  .refine((n) => Math.abs(n * 100 - Math.round(n * 100)) < 1e-6, '2 décimales au plus')
  .nullable();
const reps = z.number().int().min(1).max(REPS_MAX);
const setFields = {
  weightKg,
  reps,
  isWarmup: z.boolean(),
  isValidated: z.boolean(),
  // Baisses sans repos (drop set). Absent (ancienne version de l'app) = aucune baisse.
  drops: z.array(z.strictObject({ weightKg, reps })).max(DROPS_MAX),
};

// strict : un champ inconnu (userId, position…) est refusé, pas ignoré en silence.
const newWorkout = z.strictObject({ id: uuid, startedAt: timestamp, note: note.optional(), savedWorkoutId: uuid.optional() });
const workoutChanges = z
  .strictObject({ note: note.optional(), finishedAt: timestamp.optional() })
  .refine((c) => Object.keys(c).length > 0, 'Rien à modifier');
const newWorkoutExercise = z.strictObject({ id: uuid, exerciseId });
// Type de séries : null = rien choisi (le choix est facultatif).
const workoutExerciseChanges = z.strictObject({ setScheme: z.enum(SET_SCHEMES).nullable() });
const newSet = z.strictObject({
  id: uuid,
  performedAt: timestamp.optional(),
  ...setFields,
  isWarmup: setFields.isWarmup.default(false),
  isValidated: setFields.isValidated.default(true),
  drops: setFields.drops.default([]),
});
const setChanges = z.strictObject(setFields).partial().refine((c) => Object.keys(c).length > 0, 'Rien à modifier');
const pageQuery = z.object({
  active: z.enum(['true']).transform(() => true).optional(),
  // Séances commencées depuis cette date (calendrier du mois dans l'historique).
  from: z.iso.datetime({ offset: true }).transform((s) => new Date(s)).optional(),
  limit: z.coerce.number().int().min(1).max(PAGE_MAX).default(PAGE_DEFAULT),
  offset: z.coerce.number().int().min(0).default(0),
});
const suggestionQuery = z.object({
  group: z.enum(SPLIT_SLUGS).optional(),
  // Absent : le réglage du compte.
  rest: z.coerce.number().int().min(0).max(REST_HOURS_MAX).optional(),
});
const statsParams = z.coerce.number().pipe(exerciseId);

function parse<T>(schema: z.ZodType<T>, value: unknown): T {
  const parsed = schema.safeParse(value);
  if (!parsed.success) throw new HttpError(400, parsed.error.issues[0]?.message ?? 'Requête invalide');
  return parsed.data;
}

/** Identifiant d'URL : un id mal formé répond 404, comme un id d'un autre compte. */
function idParam(value: unknown, what: string): string {
  const parsed = uuid.safeParse(value);
  if (!parsed.success) throw new HttpError(404, `${what} introuvable`);
  return parsed.data;
}

/** 201 à la création, 200 quand la même création est rejouée (envoi hors ligne répété). */
const sendCreated = (res: Response, { created, item }: { created: boolean; item: unknown }) =>
  res.status(created ? 201 : 200).json(item);

/** Séances, exercices de séance, séries et stats. Monté après requireAuth. */
export function workoutsRouter(db: Db): Router {
  const router = Router();
  const user = (res: Response) => currentUser(res).id;

  router.get('/workouts', async (req, res) => {
    res.json(await w.listWorkouts(db, user(res), parse(pageQuery, req.query)));
  });
  router.post('/workouts', async (req, res) => {
    sendCreated(res, await w.createWorkout(db, user(res), parse(newWorkout, req.body)));
  });
  // Avant /workouts/:id, sinon « suggestion » serait lu comme un id.
  router.get('/workouts/suggestion', async (req, res) => {
    const { group, rest } = parse(suggestionQuery, req.query);
    res.json(await workoutSuggestion(db, user(res), { restHours: rest ?? currentUser(res).restHours, group }));
  });
  router.get('/workouts/:id', async (req, res) => {
    res.json(await w.getWorkout(db, user(res), idParam(req.params.id, 'Séance')));
  });
  router.patch('/workouts/:id', async (req, res) => {
    const id = idParam(req.params.id, 'Séance');
    res.json(await w.updateWorkout(db, user(res), id, parse(workoutChanges, req.body)));
  });
  router.delete('/workouts/:id', async (req, res) => {
    await w.deleteWorkout(db, user(res), idParam(req.params.id, 'Séance'));
    res.json({ deleted: true }); // JSON, comme toute réponse de l'API (voir front/src/workout/sync.ts)
  });

  router.post('/workouts/:id/exercises', async (req, res) => {
    const id = idParam(req.params.id, 'Séance');
    sendCreated(res, await w.addWorkoutExercise(db, user(res), id, parse(newWorkoutExercise, req.body)));
  });
  router.patch('/workout-exercises/:id', async (req, res) => {
    const id = idParam(req.params.id, 'Exercice de séance');
    res.json(await w.updateWorkoutExercise(db, user(res), id, parse(workoutExerciseChanges, req.body)));
  });
  router.delete('/workout-exercises/:id', async (req, res) => {
    await w.deleteWorkoutExercise(db, user(res), idParam(req.params.id, 'Exercice de séance'));
    res.json({ deleted: true }); // JSON, comme toute réponse de l'API (voir front/src/workout/sync.ts)
  });

  router.post('/workout-exercises/:id/sets', async (req, res) => {
    const id = idParam(req.params.id, 'Exercice de séance');
    sendCreated(res, await w.addSet(db, user(res), id, parse(newSet, req.body)));
  });
  router.patch('/sets/:id', async (req, res) => {
    res.json(await w.updateSet(db, user(res), idParam(req.params.id, 'Série'), parse(setChanges, req.body)));
  });
  router.delete('/sets/:id', async (req, res) => {
    await w.deleteSet(db, user(res), idParam(req.params.id, 'Série'));
    res.json({ deleted: true }); // JSON, comme toute réponse de l'API (voir front/src/workout/sync.ts)
  });

  // Paquet hors ligne : catalogue, stats de toutes les machines, séances récentes, propositions (une requête).
  router.get('/offline', async (_req, res) => {
    res.json(await offlinePack(db, user(res), currentUser(res).restHours));
  });

  router.get('/exercises/:id/stats', async (req, res) => {
    const id = statsParams.safeParse(req.params.id);
    if (!id.success) throw new HttpError(404, 'Exercice introuvable');
    res.json(await w.exerciseStats(db, user(res), id.data));
  });

  return router;
}
