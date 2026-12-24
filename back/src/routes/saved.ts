import { Router, type Response } from 'express';
import { z } from 'zod';
import { currentUser } from '../auth/middleware.js';
import type { Db } from '../db/client.js';
import { SAVED_EXERCISES_MAX, SAVED_NAME_MAX } from '../db/schema.js';
import { HttpError } from '../errors.js';
import * as saved from '../workouts/saved.js';

const uuid = z.uuid();
const name = z.string().trim().min(1, 'Donne un nom à la séance').max(SAVED_NAME_MAX);
const exerciseIds = z.array(z.number().int().positive().max(2_147_483_647)).max(SAVED_EXERCISES_MAX);
// strict : un champ inconnu (userId…) est refusé, pas ignoré en silence.
const newSaved = z.strictObject({ id: uuid, name, isFavorite: z.boolean().optional(), exerciseIds, fromWorkoutId: uuid.optional() });
const changes = z
  .strictObject({ name, isFavorite: z.boolean(), exerciseIds })
  .partial()
  .refine((c) => Object.keys(c).length > 0, 'Rien à modifier');

function parse<T>(schema: z.ZodType<T>, value: unknown): T {
  const parsed = schema.safeParse(value);
  if (!parsed.success) throw new HttpError(400, parsed.error.issues[0]?.message ?? 'Requête invalide');
  return parsed.data;
}
/** Id mal formé : 404, comme l'id d'un autre compte. */
function idParam(value: unknown): string {
  const parsed = uuid.safeParse(value);
  if (!parsed.success) throw new HttpError(404, 'Séance gardée introuvable');
  return parsed.data;
}

/** Mes séances : garder, nommer, mettre en favori, modifier, supprimer. Monté après requireAuth. */
export function savedWorkoutsRouter(db: Db): Router {
  const router = Router();
  const user = (res: Response) => currentUser(res).id;

  router.get('/saved-workouts', async (_req, res) => {
    res.json({ items: await saved.listSavedWorkouts(db, user(res)) });
  });
  router.post('/saved-workouts', async (req, res) => {
    const { created, item } = await saved.createSavedWorkout(db, user(res), parse(newSaved, req.body));
    res.status(created ? 201 : 200).json(item); // 200 : création rejouée (envoi hors ligne répété)
  });
  router.patch('/saved-workouts/:id', async (req, res) => {
    res.json(await saved.updateSavedWorkout(db, user(res), idParam(req.params.id), parse(changes, req.body)));
  });
  router.delete('/saved-workouts/:id', async (req, res) => {
    await saved.deleteSavedWorkout(db, user(res), idParam(req.params.id));
    res.json({ deleted: true }); // JSON, comme toute réponse de l'API (voir front/src/workout/sync.ts)
  });
  return router;
}
