import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { exportAccount } from '../auth/export.js';
import { currentUser, SESSION_COOKIE } from '../auth/middleware.js';
import { PASSWORD_MAX_LENGTH, verifyPassword } from '../auth/password.js';
import { deleteUser } from '../auth/users.js';
import type { Db } from '../db/client.js';
import { users } from '../db/schema.js';
import { HttpError } from '../errors.js';

const DELETE_WINDOW_MS = 15 * 60 * 1000;
const DELETE_MAX_FAILS = 5;

const deleteSchema = z.strictObject({ password: z.string().min(1).max(PASSWORD_MAX_LENGTH) });

/** Export et suppression du compte connecté (section 8 du contexte). Monté après requireAuth. */
export function accountRouter(db: Db, { secureCookie }: { secureCookie: boolean }): Router {
  const router = Router();

  router.get('/me/export', async (_req, res) => {
    const data = await exportAccount(db, currentUser(res).id);
    const day = data.exportedAt.toISOString().slice(0, 10);
    res.setHeader('Content-Disposition', `attachment; filename="sport-suivi-${day}.json"`);
    res.setHeader('Cache-Control', 'no-store');
    res.json(data);
  });

  // Mot de passe redemandé : une session volée (téléphone prêté) ne suffit pas à tout effacer.
  // Seuls les échecs comptent, par compte ; stockage en mémoire comme la connexion.
  const deleteLimiter = rateLimit({
    windowMs: DELETE_WINDOW_MS,
    limit: DELETE_MAX_FAILS,
    skipSuccessfulRequests: true,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    keyGenerator: (_req, res) => `delete:${currentUser(res).id}`,
    message: { error: 'Trop de tentatives, réessayez dans 15 minutes' },
  });

  router.delete('/me', deleteLimiter, async (req, res) => {
    const parsed = deleteSchema.safeParse(req.body);
    if (!parsed.success) throw new HttpError(400, 'Mot de passe requis');
    const { id } = currentUser(res);
    const [account] = await db.select({ passwordHash: users.passwordHash }).from(users).where(eq(users.id, id));
    // 403 et non 401 : la session reste valide, seul le mot de passe est faux.
    if (!(await verifyPassword(account?.passwordHash, parsed.data.password))) throw new HttpError(403, 'Mot de passe incorrect');
    await deleteUser(db, id); // séances, séries, machines perso et sessions partent avec le compte
    res.clearCookie(SESSION_COOKIE, { httpOnly: true, sameSite: 'lax', secure: secureCookie, path: '/' });
    res.json({ deleted: true });
  });

  return router;
}
