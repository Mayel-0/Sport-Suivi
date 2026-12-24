import { Router } from 'express';
import { and, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { currentUser } from '../auth/middleware.js';
import type { Db } from '../db/client.js';
import { bodyWeights, WEIGHT_KG } from '../db/schema.js';
import { HttpError } from '../errors.js';

/** Plus que des années de pesées hebdomadaires : la liste reste bornée. */
const WEIGHTS_MAX = 1000;
const OLDEST_DAY = '2000-01-01';
/** Un jour d'avance toléré : le téléphone peut être sur un autre fuseau que le serveur. */
const DAY_MS = 86_400_000;

const weightKg = z
  .number()
  .min(WEIGHT_KG.min)
  .max(WEIGHT_KG.max)
  .transform((n) => Math.round(n * 10) / 10);
const measuredOn = z.iso
  .date()
  .refine((d) => d >= OLDEST_DAY && d <= new Date(Date.now() + DAY_MS).toISOString().slice(0, 10), 'Date hors bornes');
const newWeight = z.strictObject({ weightKg, measuredOn: measuredOn.optional() });
const weightPatch = z
  .strictObject({ weightKg, measuredOn })
  .partial()
  .refine((p) => Object.keys(p).length > 0, 'Rien à modifier');
const weightId = z.uuid();

const columns = { id: bodyWeights.id, measuredOn: bodyWeights.measuredOn, weightKg: bodyWeights.weightKg };

/** Lit l'id de l'URL : un id mal formé vaut une mesure absente (404), jamais une erreur de la base. */
function idOf(value: unknown): string {
  const parsed = weightId.safeParse(value);
  if (!parsed.success) throw new HttpError(404, 'Mesure introuvable');
  return parsed.data;
}

/**
 * Suivi du poids (ticket 15) : une mesure datée par saisie, chaque mesure se corrige ou se supprime.
 * Toutes les requêtes filtrent sur le compte connecté. Les valeurs ne sont jamais journalisées.
 */
export function weightsRouter(db: Db): Router {
  const router = Router();

  router.get('/me/weights', async (_req, res) => {
    const items = await db
      .select(columns)
      .from(bodyWeights)
      .where(eq(bodyWeights.userId, currentUser(res).id))
      .orderBy(desc(bodyWeights.measuredOn), desc(bodyWeights.createdAt))
      .limit(WEIGHTS_MAX);
    res.json({ items });
  });

  router.post('/me/weights', async (req, res) => {
    const parsed = newWeight.safeParse(req.body);
    if (!parsed.success) throw new HttpError(400, `Poids entre ${WEIGHT_KG.min} et ${WEIGHT_KG.max} kg`);
    const { weightKg: kg, measuredOn: day = new Date().toISOString().slice(0, 10) } = parsed.data;
    const [item] = await db.insert(bodyWeights).values({ userId: currentUser(res).id, weightKg: kg, measuredOn: day }).returning(columns);
    res.status(201).json(item);
  });

  router.patch('/me/weights/:id', async (req, res) => {
    const id = idOf(req.params.id);
    const parsed = weightPatch.safeParse(req.body);
    if (!parsed.success) throw new HttpError(400, `Poids entre ${WEIGHT_KG.min} et ${WEIGHT_KG.max} kg`);
    const [item] = await db
      .update(bodyWeights)
      .set(parsed.data)
      .where(and(eq(bodyWeights.id, id), eq(bodyWeights.userId, currentUser(res).id)))
      .returning(columns);
    if (!item) throw new HttpError(404, 'Mesure introuvable');
    res.json(item);
  });

  router.delete('/me/weights/:id', async (req, res) => {
    const id = idOf(req.params.id);
    const [gone] = await db
      .delete(bodyWeights)
      .where(and(eq(bodyWeights.id, id), eq(bodyWeights.userId, currentUser(res).id)))
      .returning({ id: bodyWeights.id });
    if (!gone) throw new HttpError(404, 'Mesure introuvable');
    res.status(204).end();
  });

  return router;
}
