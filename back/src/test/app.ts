import { createApp } from '../app.js';
import type { Db } from '../db/client.js';

export const TEST_ORIGIN = 'http://localhost:5173';

/** App de test. Sans db, seules les routes qui n'y touchent pas sont utilisables. */
export function testApp({
  db = {} as Db,
  checkDb = async () => {},
  nodeEnv = 'test' as const,
  maxUsers = 100,
  maxPerDay = 20,
}: { db?: Db; checkDb?: () => Promise<void>; nodeEnv?: 'test' | 'production'; maxUsers?: number; maxPerDay?: number } = {}) {
  return createApp({
    db,
    checkDb,
    config: { NODE_ENV: nodeEnv, APP_ORIGIN: TEST_ORIGIN, REGISTER_MAX_USERS: maxUsers, REGISTER_MAX_PER_DAY: maxPerDay },
  });
}
