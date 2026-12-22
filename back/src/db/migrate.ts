import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { loadConfig } from '../config.js';
import { createDb } from './client.js';

const { DATABASE_URL } = loadConfig();
const { db, pool } = createDb(DATABASE_URL);

try {
  await migrate(db, { migrationsFolder: new URL('../../drizzle', import.meta.url).pathname });
  console.log('Migrations appliquées.');
} finally {
  await pool.end();
}
