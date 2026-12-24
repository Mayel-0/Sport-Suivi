import { Router } from 'express';
import { z } from 'zod';
import { currentUser } from '../auth/middleware.js';
import { createExercise, getExercise, listExercises, listMuscleGroups } from '../catalog/exercises.js';
import { EQUIPMENT_CODES, MUSCLE_SLUGS } from '../catalog/reference.js';
import type { Db } from '../db/client.js';
import { HttpError } from '../errors.js';
import { INCREMENT_MAX_KG } from '../db/schema.js';
import { setIncrement } from '../workouts/increments.js';

const PAGE_DEFAULT = 30;
const PAGE_MAX = 100;
const NAME_MAX = 80;
const QUERY_MAX = 80;

const listQuerySchema = z.object({
  q: z.string().trim().max(QUERY_MAX).optional(),
  // « chest » ou « lats,traps,lower_back » (filtre par groupe de la feuille d'ajout).
  muscle: z
    .string()
    .transform((s) => s.split(','))
    .pipe(z.array(z.enum(MUSCLE_SLUGS)).min(1).max(MUSCLE_SLUGS.length))
    .optional(),
  equipment: z.enum(EQUIPMENT_CODES).optional(),
  limit: z.coerce.number().int().min(1).max(PAGE_MAX).default(PAGE_DEFAULT),
  offset: z.coerce.number().int().min(0).default(0),
});

const idSchema = z.coerce.number().int().positive().max(2_147_483_647);

const muscleList = z.array(z.enum(MUSCLE_SLUGS)).max(MUSCLE_SLUGS.length);
// strict : un champ inconnu (ownerId, source…) est refusé, pas ignoré en silence.
const newExerciseSchema = z
  .strictObject({
    name: z.string().trim().min(1, 'Nom requis').max(NAME_MAX),
    equipment: z.enum(EQUIPMENT_CODES).default('machine'),
    primaryMuscles: muscleList.min(1, 'Au moins un muscle principal'),
    secondaryMuscles: muscleList.default([]),
  })
  .refine((e) => !e.secondaryMuscles.some((m) => e.primaryMuscles.includes(m)), {
    message: 'Un muscle ne peut pas être à la fois principal et secondaire',
  })
  .transform((e) => ({
    ...e,
    primaryMuscles: [...new Set(e.primaryMuscles)],
    secondaryMuscles: [...new Set(e.secondaryMuscles)],
  }));

const incrementSchema = z.strictObject({
  incrementKg: z
    .number()
    .positive()
    .max(INCREMENT_MAX_KG)
    .refine((n) => Math.abs(n * 100 - Math.round(n * 100)) < 1e-6, '2 décimales au plus')
    .nullable(),
});

const firstIssue = (error: z.ZodError) => error.issues[0]?.message ?? 'Requête invalide';

/** Catalogue : monté après requireAuth, chaque requête est filtrée sur l'utilisateur connecté. */
export function catalogRouter(db: Db): Router {
  const router = Router();

  router.get('/muscle-groups', async (_req, res) => {
    res.json(await listMuscleGroups(db));
  });

  router.get('/exercises', async (req, res) => {
    const parsed = listQuerySchema.safeParse(req.query);
    if (!parsed.success) throw new HttpError(400, 'Filtres invalides');
    res.json(await listExercises(db, currentUser(res).id, parsed.data));
  });

  router.get('/exercises/:id', async (req, res) => {
    const id = idSchema.safeParse(req.params.id);
    // Exercice d'un autre ou inexistant : même réponse, rien ne trahit son existence.
    const exercise = id.success ? await getExercise(db, currentUser(res).id, id.data) : undefined;
    if (!exercise) throw new HttpError(404, 'Exercice introuvable');
    res.json(exercise);
  });

  // Cran de la machine (fiche), facultatif : null le retire.
  router.put('/exercises/:id/increment', async (req, res) => {
    const id = idSchema.safeParse(req.params.id);
    if (!id.success) throw new HttpError(404, 'Exercice introuvable');
    const parsed = incrementSchema.safeParse(req.body);
    if (!parsed.success) throw new HttpError(400, firstIssue(parsed.error));
    res.json(await setIncrement(db, currentUser(res).id, id.data, parsed.data.incrementKg));
  });

  router.post('/exercises', async (req, res) => {
    const parsed = newExerciseSchema.safeParse(req.body);
    if (!parsed.success) throw new HttpError(400, firstIssue(parsed.error));
    res.status(201).json(await createExercise(db, currentUser(res).id, parsed.data));
  });

  return router;
}
