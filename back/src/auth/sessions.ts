import { createHash, randomBytes } from 'node:crypto';
import { and, eq, gt, lt } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import { sessions, users } from '../db/schema.js';

export const SESSION_DAYS = 30;
const SESSION_MS = SESSION_DAYS * 24 * 60 * 60 * 1000;
const TOKEN_BYTES = 32;

/** Ce que /api/me renvoie : réglages et réponses de /bienvenue, jamais le hash ni les mesures de poids. */
export const accountColumns = {
  id: users.id,
  email: users.email,
  theme: users.theme,
  restHours: users.restHours,
  goal: users.goal,
  intensity: users.intensity,
  level: users.level,
  heightCm: users.heightCm,
};

export type SessionUser = Pick<typeof users.$inferSelect, keyof typeof accountColumns>;

const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

/** Crée une session et renvoie le jeton en clair (à placer dans le cookie, jamais en base). */
export async function createSession(db: Db, userId: string) {
  const token = randomBytes(TOKEN_BYTES).toString('base64url');
  const expiresAt = new Date(Date.now() + SESSION_MS);
  await db.delete(sessions).where(lt(sessions.expiresAt, new Date())); // ménage des sessions expirées
  await db.insert(sessions).values({ tokenHash: hashToken(token), userId, expiresAt });
  return { token, maxAge: SESSION_MS };
}

export async function findSessionUser(db: Db, token: string): Promise<SessionUser | undefined> {
  const [row] = await db
    .select(accountColumns)
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(and(eq(sessions.tokenHash, hashToken(token)), gt(sessions.expiresAt, new Date())));
  return row;
}

export async function deleteSession(db: Db, token: string) {
  await db.delete(sessions).where(eq(sessions.tokenHash, hashToken(token)));
}
