import express from 'express';
import helmet from 'helmet';
import { errorHandler, notFound } from './errors.js';
import { healthRouter, type DbCheck } from './routes/health.js';

const JSON_BODY_LIMIT = '100kb';

export function createApp({ checkDb }: { checkDb: DbCheck }) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 'loopback'); // derrière Nginx en production
  app.use(helmet());
  app.use(express.json({ limit: JSON_BODY_LIMIT }));

  app.use('/api/health', healthRouter(checkDb));

  app.use('/api', notFound);
  app.use(errorHandler);
  return app;
}
