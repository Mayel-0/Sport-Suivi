import { hash, verify } from '@node-rs/argon2';
import { HttpError } from '../errors.js';

// Réglages par défaut de @node-rs/argon2 : argon2id, 19 Mio, 2 passes (recommandation OWASP).
export const PASSWORD_MIN_LENGTH = 12;
export const PASSWORD_MAX_LENGTH = 256;

// Chaque hachage ou vérification réserve 19 Mio. L'API a 200 Mo sur la VM : on en lance au plus 2
// à la fois (38 Mio), les autres attendent leur tour. Au-delà de 32 en attente, on refuse (503).
export const ARGON2_MAX_CONCURRENT = 2;
export const ARGON2_MAX_WAITING = 32;

/** File d'attente : au plus `max` tâches en même temps, `maxWaiting` en attente. */
export function limitConcurrency(max: number, maxWaiting: number) {
  let running = 0;
  const waiting: (() => void)[] = [];
  return async <T>(task: () => Promise<T>): Promise<T> => {
    if (running < max) running++;
    else if (waiting.length >= maxWaiting) throw new HttpError(503, 'Serveur occupé, réessaie dans un instant');
    else await new Promise<void>((resolve) => waiting.push(resolve)); // la place est passée de main en main
    try {
      return await task();
    } finally {
      const next = waiting.shift();
      if (next) next();
      else running--;
    }
  };
}

const argon2 = limitConcurrency(ARGON2_MAX_CONCURRENT, ARGON2_MAX_WAITING);

export const hashPassword = (password: string) => argon2(() => hash(password));

let dummyHash: Promise<string> | undefined;

/**
 * Vérifie un mot de passe. Sans compte (hash absent), on vérifie quand même contre un hash
 * factice : la réponse prend le même temps, que l'email existe ou non.
 */
export async function verifyPassword(storedHash: string | undefined, password: string) {
  if (storedHash) return argon2(() => verify(storedHash, password));
  dummyHash ??= hashPassword('mot-de-passe-factice-pour-le-temps-constant').catch((err: unknown) => {
    dummyHash = undefined; // refusé (serveur occupé) : on réessaiera à la prochaine demande
    throw err;
  });
  const fake = await dummyHash;
  await argon2(() => verify(fake, password));
  return false;
}
