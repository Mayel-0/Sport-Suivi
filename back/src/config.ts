import { z } from 'zod';

const DEV_APP_ORIGIN = 'http://localhost:5173';

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().positive().default(3000),
    DATABASE_URL: z.url(),
    // Origine publique du front (protection CSRF), ex. https://sport.mael-llado.com
    APP_ORIGIN: z.url().optional(),
    // Inscription ouverte : nombre maximal de comptes, et de comptes créés par jour (toutes IP).
    REGISTER_MAX_USERS: z.coerce.number().int().min(0).default(100),
    REGISTER_MAX_PER_DAY: z.coerce.number().int().min(0).default(20),
  })
  .transform((env, ctx) => {
    if (!env.APP_ORIGIN && env.NODE_ENV === 'production') {
      ctx.addIssue({ code: 'custom', path: ['APP_ORIGIN'], message: 'obligatoire en production' });
      return z.NEVER;
    }
    return { ...env, APP_ORIGIN: new URL(env.APP_ORIGIN ?? DEV_APP_ORIGIN).origin };
  });

// En production, l'API n'écoute que sur la boucle locale : seul Nginx l'atteint.
// Ailleurs, '::' = toutes les interfaces, IPv4 et IPv6 (comportement par défaut de Node).
export function listenHost(config: Pick<Config, 'NODE_ENV'>): string {
  return config.NODE_ENV === 'production' ? '127.0.0.1' : '::';
}

export type Config = z.infer<typeof envSchema>;

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const parsed = envSchema.safeParse(env);
  if (!parsed.success) {
    const fields = parsed.error.issues.map((issue) => issue.path.join('.')).join(', ');
    throw new Error(`Variables d'environnement invalides ou manquantes : ${fields}`);
  }
  return parsed.data;
}
