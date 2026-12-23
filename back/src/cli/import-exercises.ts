import { createHash } from 'node:crypto';
import { importCatalog } from '../catalog/import.js';
import { loadConfig } from '../config.js';
import { createDb } from '../db/client.js';

// Version figée de free-exercise-db (domaine public, Unlicense). Changer de version = changer
// le commit ET l'empreinte, après avoir relu les différences.
const SOURCE_COMMIT = 'a304abf2afcf2d2e89db658431f2a1ae52b5ebf1';
const SOURCE_SHA256 = '92bc8e1dc8f083023edfdf3e10eae7e829e9f64d3d3631d7d268b438b38dc248';
const SOURCE_URL = `https://raw.githubusercontent.com/yuhonas/free-exercise-db/${SOURCE_COMMIT}/dist/exercises.json`;
const DOWNLOAD_TIMEOUT_MS = 30_000;

async function download() {
  const res = await fetch(SOURCE_URL, { signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS) });
  if (!res.ok) throw new Error(`Téléchargement impossible (${res.status}) : ${SOURCE_URL}`);
  const bytes = Buffer.from(await res.arrayBuffer());
  const hash = createHash('sha256').update(bytes).digest('hex');
  if (hash !== SOURCE_SHA256) throw new Error(`Empreinte inattendue (${hash}) : fichier source modifié ?`);
  return JSON.parse(bytes.toString('utf8')) as unknown;
}

async function main() {
  const data = await download();
  const { db, pool } = createDb(loadConfig().DATABASE_URL);
  try {
    const { exercises, translated } = await importCatalog(db, data);
    console.log(`Catalogue importé : ${exercises} exercices, dont ${translated} traduits en français.`);
  } finally {
    await pool.end();
  }
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
