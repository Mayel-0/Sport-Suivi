import { drizzle } from 'drizzle-orm/node-postgres';
import { sql } from 'drizzle-orm';
import pg from 'pg';
import * as schema from './schema.js';

export function createDb(databaseUrl: string) {
  const pool = new pg.Pool({ connectionString: databaseUrl });
  const db = drizzle(pool, { schema });
  const checkDb = async () => {
    await db.execute(sql`select 1`);
  };
  return { db, pool, checkDb };
}

export type Db = ReturnType<typeof createDb>['db'];
