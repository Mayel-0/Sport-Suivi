import type { Request, RequestHandler, Response } from 'express';
import type { Db } from '../db/client.js';
import { HttpError } from '../errors.js';
import { findSessionUser, type SessionUser } from './sessions.js';

export const SESSION_COOKIE = 'sid';
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

export function readSessionToken(req: Request): string | undefined {
  for (const part of (req.headers.cookie ?? '').split(';')) {
    const [name, ...value] = part.trim().split('=');
    if (name === SESSION_COOKIE) return value.join('=') || undefined;
  }
  return undefined;
}

/** Utilisateur connecté, posé par requireAuth. */
export const currentUser = (res: Response) => res.locals.user as SessionUser;

/**
 * CSRF : une requête d'écriture doit venir de notre origine. Les navigateurs envoient toujours
 * Origin sur un POST/PATCH/DELETE ; une requête sans Origin (ou d'une autre origine) est refusée.
 */
export function sameOrigin(appOrigin: string): RequestHandler {
  return (req, _res, next) => {
    if (SAFE_METHODS.has(req.method) || req.headers.origin === appOrigin) return next();
    next(new HttpError(403, 'Origine refusée'));
  };
}

export function requireAuth(db: Db): RequestHandler {
  return async (req, res, next) => {
    const token = readSessionToken(req);
    const user = token ? await findSessionUser(db, token) : undefined;
    if (!user) return next(new HttpError(401, 'Non connecté'));
    res.locals.user = user;
    next();
  };
}
