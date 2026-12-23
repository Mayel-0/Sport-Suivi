import { eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import type { Db } from '../db/client.js';
import { sessions, users, workouts } from '../db/schema.js';
import { hashPassword, PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from './password.js';

export const emailSchema = z.string().trim().toLowerCase().pipe(z.email().max(254));
export const passwordSchema = z
  .string()
  .min(PASSWORD_MIN_LENGTH, `${PASSWORD_MIN_LENGTH} caractères minimum`)
  .max(PASSWORD_MAX_LENGTH);

export async function findUserByEmail(db: Db, email: string) {
  const [user] = await db
    .select()
    .from(users)
    .where(eq(sql`lower(${users.email})`, email.toLowerCase()));
  return user;
}

export async function createUser(db: Db, email: string, password: string) {
  const [user] = await db
    .insert(users)
    .values({ email: emailSchema.parse(email), passwordHash: await hashPassword(passwordSchema.parse(password)) })
    .returning({ id: users.id, email: users.email });
  return user;
}

/** Change le mot de passe et ferme toutes les sessions ouvertes du compte. */
export async function setPassword(db: Db, email: string, password: string) {
  const passwordHash = await hashPassword(passwordSchema.parse(password));
  return db.transaction(async (tx) => {
    const [user] = await tx
      .update(users)
      .set({ passwordHash })
      .where(eq(sql`lower(${users.email})`, emailSchema.parse(email)))
      .returning({ id: users.id });
    if (!user) return false;
    await tx.delete(sessions).where(eq(sessions.userId, user.id));
    return true;
  });
}

/**
 * Supprime un compte et toutes ses données. Les séances partent d'abord : sinon la contrainte
 * restrict de workout_exercises bloque la cascade vers ses machines perso.
 */
export async function deleteUser(db: Db, userId: string) {
  await db.transaction(async (tx) => {
    await tx.delete(workouts).where(eq(workouts.userId, userId));
    await tx.delete(users).where(eq(users.id, userId));
  });
}

// Verrou des inscriptions : deux demandes simultanées ne dépassent pas le plafond de comptes.
const REGISTER_LOCK = 473_001;

export async function countUsers(db: Pick<Db, 'select'>) {
  const [{ total }] = await db.select({ total: sql<number>`count(*)::int` }).from(users);
  return total;
}

export type RegisterResult =
  | { ok: true; user: Pick<typeof users.$inferSelect, 'id' | 'email' | 'theme' | 'restHours'> }
  | { ok: false; reason: 'taken' | 'full' };

/**
 * Crée un compte si le plafond n'est pas atteint. Mot de passe déjà haché (hors verrou : argon2 est lent).
 * Email déjà pris, même par une demande arrivée en même temps : 'taken' (index unique sur lower(email)).
 */
export async function registerUser(db: Db, email: string, passwordHash: string, maxUsers: number): Promise<RegisterResult> {
  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(${REGISTER_LOCK})`);
    if ((await countUsers(tx)) >= maxUsers) return { ok: false, reason: 'full' };
    const [user] = await tx
      .insert(users)
      .values({ email, passwordHash })
      .onConflictDoNothing()
      .returning({ id: users.id, email: users.email, theme: users.theme, restHours: users.restHours });
    return user ? { ok: true, user } : { ok: false, reason: 'taken' };
  });
}
