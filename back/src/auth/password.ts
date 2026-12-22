import { hash, verify } from '@node-rs/argon2';

// Réglages par défaut de @node-rs/argon2 : argon2id, 19 Mio, 2 passes (recommandation OWASP).
export const PASSWORD_MIN_LENGTH = 12;
export const PASSWORD_MAX_LENGTH = 256;

export const hashPassword = (password: string) => hash(password);

let dummyHash: Promise<string> | undefined;

/**
 * Vérifie un mot de passe. Sans compte (hash absent), on vérifie quand même contre un hash
 * factice : la réponse prend le même temps, que l'email existe ou non.
 */
export async function verifyPassword(storedHash: string | undefined, password: string) {
  if (storedHash) return verify(storedHash, password);
  dummyHash ??= hash('mot-de-passe-factice-pour-le-temps-constant');
  await verify(await dummyHash, password);
  return false;
}
