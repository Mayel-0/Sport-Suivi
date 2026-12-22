import { Router } from 'express';

export type DbCheck = () => Promise<void>;

export function healthRouter(checkDb: DbCheck): Router {
  const router = Router();
  router.get('/', async (_req, res) => {
    try {
      await checkDb();
      res.json({ status: 'ok', db: 'ok' });
    } catch (err) {
      console.error('Health check base de données :', err);
      res.status(503).json({ status: 'degraded', db: 'down' });
    }
  });
  return router;
}
