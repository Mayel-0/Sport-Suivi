import { Router, type CookieOptions, type Response } from 'express';
import { rateLimit } from 'express-rate-limit';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { currentUser, readSessionToken, SESSION_COOKIE } from '../auth/middleware.js';
import { PASSWORD_MAX_LENGTH, verifyPassword } from '../auth/password.js';
import { accountColumns, createSession, deleteSession, type SessionUser } from '../auth/sessions.js';
import { emailSchema, findUserByEmail } from '../auth/users.js';
import type { Db } from '../db/client.js';
import { GOALS, HEIGHT_CM, INTENSITIES, LEVELS, REST_HOURS_MAX, THEMES, users } from '../db/schema.js';
import { HttpError } from '../errors.js';

const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_MAX_FAILS_PER_IP = 20;
const LOGIN_MAX_FAILS_PER_EMAIL = 5;
const BAD_CREDENTIALS = 'Email ou mot de passe incorrect';

const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1).max(PASSWORD_MAX_LENGTH),
});

// Seuls les échecs comptent (skipSuccessfulRequests). Stockage en mémoire : un seul process PM2.
const loginLimiter = (limit: number, keyGenerator?: (req: { body?: unknown; ip?: string }) => string) =>
  rateLimit({
    windowMs: LOGIN_WINDOW_MS,
    limit,
    skipSuccessfulRequests: true,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { error: 'Trop de tentatives, réessaie dans 15 minutes' },
    ...(keyGenerator && { keyGenerator }),
  });

const preferencesSchema = z
  .strictObject({
    theme: z.enum(THEMES),
    restHours: z.number().int().min(0).max(REST_HOURS_MAX),
    // Réponses de /bienvenue : null efface la réponse (tout reste facultatif).
    goal: z.enum(GOALS).nullable(),
    intensity: z.enum(INTENSITIES).nullable(),
    level: z.enum(LEVELS).nullable(),
    heightCm: z.number().int().min(HEIGHT_CM.min).max(HEIGHT_CM.max).nullable(),
  })
  .partial()
  .refine((p) => Object.keys(p).length > 0, 'Rien à modifier');

const emailKey = (req: { body?: unknown }) => {
  const email = (req.body as { email?: unknown } | undefined)?.email;
  return typeof email === 'string' ? `email:${email.trim().toLowerCase()}` : 'email:-';
};

const sessionCookieOptions = (secureCookie: boolean): CookieOptions => ({ httpOnly: true, sameSite: 'lax', secure: secureCookie, path: '/' });

/** Ouvre une session (cookie HttpOnly) et renvoie le compte : fin de la connexion et de l'inscription. */
export async function startSession(db: Db, res: Response, user: SessionUser, secureCookie: boolean, status = 200) {
  const { token, maxAge } = await createSession(db, user.id);
  res.cookie(SESSION_COOKIE, token, { ...sessionCookieOptions(secureCookie), maxAge });
  const account = Object.fromEntries(Object.keys(accountColumns).map((key) => [key, user[key as keyof SessionUser]]));
  res.status(status).json(account);
}

export function loginRouter(db: Db, { secureCookie }: { secureCookie: boolean }): Router {
  const router = Router();

  router.post(
    '/',
    loginLimiter(LOGIN_MAX_FAILS_PER_IP),
    loginLimiter(LOGIN_MAX_FAILS_PER_EMAIL, emailKey),
    async (req, res) => {
      const parsed = loginSchema.safeParse(req.body);
      if (!parsed.success) throw new HttpError(400, 'Email et mot de passe requis');
      const { email, password } = parsed.data;

      const user = await findUserByEmail(db, email);
      if (!(await verifyPassword(user?.passwordHash, password)) || !user) {
        throw new HttpError(401, BAD_CREDENTIALS);
      }
      await startSession(db, res, user, secureCookie);
    },
  );
  return router;
}

/** Routes réservées aux utilisateurs connectés (montées après requireAuth). */
export function sessionRouter(db: Db, { secureCookie }: { secureCookie: boolean }): Router {
  const router = Router();
  router.post('/auth/logout', async (req, res) => {
    const token = readSessionToken(req);
    if (token) await deleteSession(db, token);
    res.clearCookie(SESSION_COOKIE, sessionCookieOptions(secureCookie));
    res.status(204).end();
  });
  router.get('/me', (_req, res) => {
    res.json(currentUser(res));
  });
  // Préférences du compte (thème, repos, réponses de /bienvenue). Ne modifie que l'utilisateur connecté.
  router.patch('/me', async (req, res) => {
    const parsed = preferencesSchema.safeParse(req.body);
    if (!parsed.success) throw new HttpError(400, 'Préférence invalide');
    const [updated] = await db.update(users).set(parsed.data).where(eq(users.id, currentUser(res).id)).returning(accountColumns);
    res.json(updated);
  });
  return router;
}
