import type { ErrorRequestHandler, RequestHandler } from 'express';

export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export const notFound: RequestHandler = (_req, _res, next) => {
  next(new HttpError(404, 'Ressource introuvable'));
};

/**
 * Erreur interne sans les valeurs envoyées : une requête refusée par la base porte ses paramètres
 * (poids, taille…) dans son message et son détail. On garde le code, la contrainte et la pile du code.
 */
export function logSafe(err: unknown): unknown {
  if (!(err instanceof Error)) return 'Erreur interne (non Error)';
  const db = (err as { cause?: unknown }).cause ?? err;
  const { code, constraint, table } = db as { code?: unknown; constraint?: unknown; table?: unknown };
  if (typeof code !== 'string' && !('params' in err)) return err;
  // Seules les lignes « at … » de la pile : le message, sur plusieurs lignes, porte la requête et ses valeurs.
  const where = (err.stack ?? '').split('\n').filter((line) => /^\s+at /.test(line)).join('\n');
  return `${err.name} base de données (code ${String(code)}, table ${String(table)}, contrainte ${String(constraint)})\n${where}`;
}

// Le détail des erreurs internes reste dans les logs serveur, jamais dans la réponse.
export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof HttpError) {
    res.status(err.status).json({ error: err.message });
    return;
  }
  const status = typeof err?.status === 'number' && err.status < 500 ? err.status : 500;
  if (status === 500) console.error(logSafe(err));
  res.status(status).json({ error: status === 500 ? 'Erreur interne' : 'Requête invalide' });
};
