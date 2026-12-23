import { Router } from 'express';
import { rateLimit, type Options } from 'express-rate-limit';
import { z } from 'zod';
import { hashPassword } from '../auth/password.js';
import { countUsers, emailSchema, findUserByEmail, passwordSchema, registerUser } from '../auth/users.js';
import type { Db } from '../db/client.js';
import { HttpError } from '../errors.js';
import { startSession } from './auth.js';

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
const ATTEMPTS_WINDOW_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS_PER_IP = 20; // toutes les demandes : freine aussi le test d'emails déjà pris
const MAX_ACCOUNTS_PER_IP = 5; // par heure

const EMAIL_TAKEN = 'Un compte existe déjà avec cet email. Connecte-toi.';
const REGISTRATION_FULL = 'Les inscriptions sont complètes pour le moment.';

// `site` : champ piège, caché aux humains. Un robot qui remplit tout le formulaire le remplit aussi.
const registerSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
  site: z.string().max(200).optional(),
});

const limiter = (options: Partial<Options>) =>
  rateLimit({ standardHeaders: 'draft-8', legacyHeaders: false, ...options });

function firstIssue(error: z.ZodError) {
  const issue = error.issues[0];
  if (issue?.path[0] === 'email') return 'Email invalide';
  if (issue?.path[0] === 'password') return `Mot de passe : ${issue.message}`;
  return 'Email et mot de passe requis';
}

interface RegisterOptions {
  secureCookie: boolean;
  maxUsers: number;
  maxPerDay: number;
}

/** Inscription ouverte : crée le compte et ouvre la session. Stockage des limites en mémoire (un process). */
export function registerRouter(db: Db, { secureCookie, maxUsers, maxPerDay }: RegisterOptions): Router {
  const router = Router();
  router.post(
    '/',
    limiter({ windowMs: ATTEMPTS_WINDOW_MS, limit: MAX_ATTEMPTS_PER_IP, message: { error: 'Trop de tentatives, réessaie dans 15 minutes' } }),
    // Seuls les comptes créés comptent (skipFailedRequests).
    limiter({ windowMs: HOUR_MS, limit: MAX_ACCOUNTS_PER_IP, skipFailedRequests: true, message: { error: 'Trop de comptes créés depuis cette connexion, réessaie dans une heure' } }),
    limiter({ windowMs: DAY_MS, limit: maxPerDay, skipFailedRequests: true, keyGenerator: () => 'tous', message: { error: "Trop d'inscriptions aujourd'hui, réessaie demain" } }),
    async (req, res) => {
      const parsed = registerSchema.safeParse(req.body);
      if (!parsed.success) throw new HttpError(400, firstIssue(parsed.error));
      const { email, password, site } = parsed.data;
      if (site) throw new HttpError(400, 'Inscription refusée');

      // Vérifiés avant de hacher (argon2 coûte 19 Mio) ; la course entre deux demandes est réglée en base.
      if ((await countUsers(db)) >= maxUsers) throw new HttpError(403, REGISTRATION_FULL);
      if (await findUserByEmail(db, email)) throw new HttpError(409, EMAIL_TAKEN);
      const result = await registerUser(db, email, await hashPassword(password), maxUsers);
      if (!result.ok) throw result.reason === 'full' ? new HttpError(403, REGISTRATION_FULL) : new HttpError(409, EMAIL_TAKEN);
      await startSession(db, res, result.user, secureCookie, 201);
    },
  );
  return router;
}
