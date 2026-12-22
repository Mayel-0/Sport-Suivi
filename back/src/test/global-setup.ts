import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { createDb } from '../db/client.js';

// Applique les migrations sur la base de test avant la suite.
export default async function setup() {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) {
    console.warn('TEST_DATABASE_URL absent : tests sur base ignorés (voir README).');
    return;
  }
  const { db, pool } = createDb(url);
  try {
    await migrate(db, { migrationsFolder: new URL('../../drizzle', import.meta.url).pathname });
  } finally {
    await pool.end();
  }
}
