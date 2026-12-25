import express from 'express';
import helmet from 'helmet';
import { requireAuth, sameOrigin } from './auth/middleware.js';
import type { Config } from './config.js';
import type { Db } from './db/client.js';
import { errorHandler, notFound } from './errors.js';
import { accountRouter } from './routes/account.js';
import { weightsRouter } from './routes/weights.js';
import { loginRouter, sessionRouter } from './routes/auth.js';
import { registerRouter } from './routes/register.js';
import { catalogRouter } from './routes/exercises.js';
import { healthRouter, type DbCheck } from './routes/health.js';
import { savedWorkoutsRouter } from './routes/saved.js';
import { workoutsRouter } from './routes/workouts.js';

const JSON_BODY_LIMIT = '100kb';

interface AppDeps {
  db: Db;
  checkDb: DbCheck;
  config: Pick<Config, 'NODE_ENV' | 'APP_ORIGIN' | 'REGISTER_MAX_USERS' | 'REGISTER_MAX_PER_DAY'>;
}

export function createApp({ db, checkDb, config }: AppDeps) {
  const secureCookie = config.NODE_ENV === 'production';
  const app = express();
  app.disable('x-powered-by');
  // Derrière Nginx en local sur la VM : req.ip = X-Forwarded-For posé par Nginx (voir PROJET.md).
  app.set('trust proxy', 'loopback');
  app.use(helmet());
  app.use(express.json({ limit: JSON_BODY_LIMIT }));

  // Réponses de l'API jamais gardées (navigateur, service worker, intermédiaires) : données d'un compte.
  // Le hors-ligne passe par IndexedDB, rattaché au compte (front/src/offline/).
  app.use('/api', (_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  // Public : santé, connexion et inscription. Tout le reste de /api exige une session.
  app.use('/api/health', healthRouter(checkDb));
  app.use('/api', sameOrigin(config.APP_ORIGIN));
  app.use('/api/auth/login', loginRouter(db, { secureCookie }));
  app.use('/api/auth/register', registerRouter(db, { secureCookie, maxUsers: config.REGISTER_MAX_USERS, maxPerDay: config.REGISTER_MAX_PER_DAY }));
  app.use('/api', requireAuth(db));
  app.use('/api', sessionRouter(db, { secureCookie }));
  app.use('/api', accountRouter(db, { secureCookie }));
  app.use('/api', weightsRouter(db));
  app.use('/api', catalogRouter(db));
  app.use('/api', workoutsRouter(db));
  app.use('/api', savedWorkoutsRouter(db));

  app.use('/api', notFound);
  app.use(errorHandler);
  return app;
}
