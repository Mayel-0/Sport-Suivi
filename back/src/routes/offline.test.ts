import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { importCatalog } from '../catalog/import.js';
import { testApp } from '../test/app.js';
import { testDbUrl, useTestDb } from '../test/db.js';
import { loggedInAs, SOURCE_SAMPLE } from '../test/fixtures.js';

type Client = Awaited<ReturnType<typeof loggedInAs>>;
const daysAgo = (d: number) => new Date(Date.now() - d * 86_400_000).toISOString();

describe.skipIf(!testDbUrl)('GET /api/offline : paquet hors ligne', () => {
  const { db } = useTestDb();
  let app: ReturnType<typeof testApp>;
  let mael: Client;
  let autre: Client;
  let presse: number;

  async function workout(client: Client, days: number, exerciseId: number, sets: { weightKg: number; reps: number }[]) {
    const id = randomUUID();
    const weId = randomUUID();
    await client.post('/api/workouts', { id, startedAt: daysAgo(days) });
    await client.post(`/api/workouts/${id}/exercises`, { id: weId, exerciseId });
    for (const set of sets) await client.post(`/api/workout-exercises/${weId}/sets`, { id: randomUUID(), isWarmup: false, ...set });
    await client.patch(`/api/workouts/${id}`, { finishedAt: new Date(Date.parse(daysAgo(days)) + 3_600_000).toISOString() });
    return id;
  }

  beforeEach(async () => {
    app = testApp({ db });
    await importCatalog(db, SOURCE_SAMPLE);
    mael = await loggedInAs(db, app, 'mael@example.com');
    autre = await loggedInAs(db, app, 'autre@example.com');
    const items = (await mael.get('/api/exercises?q=leg press')).body.items as { id: number }[];
    presse = items[0].id;
  });

  it('exige une session et ne se garde jamais', async () => {
    expect((await request(app).get('/api/offline')).status).toBe(401);
    const res = await mael.get('/api/offline');
    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBe('no-store');
    expect((await mael.get('/api/me')).headers['cache-control']).toBe('no-store');
  });

  it('reprend les stats de chaque machine faite, comme la fiche', async () => {
    await workout(mael, 3, presse, [{ weightKg: 100, reps: 8 }, { weightKg: 110, reps: 5 }]);
    const last = await workout(mael, 1, presse, [{ weightKg: 105, reps: 6 }]);
    const pack = (await mael.get('/api/offline')).body;
    const fiche = (await mael.get(`/api/exercises/${presse}/stats`)).body;
    expect(pack.stats[presse]).toEqual(fiche);
    expect(Object.keys(pack.stats)).toEqual([String(presse)]);
    expect(pack.catalog.find((e: { id: number }) => e.id === presse).last).toEqual({ weightKg: 105, reps: 6 });
    expect(pack.recent.items.map((w: { id: string }) => w.id)[0]).toBe(last);
    expect(pack.details.map((w: { id: string }) => w.id)).toEqual(pack.recent.items.map((w: { id: string }) => w.id));
    expect(Object.keys(pack.suggestions).sort()).toEqual(['auto', 'legs', 'pull', 'push', 'shoulders_abs']);
    expect(Array.isArray(pack.saved)).toBe(true);
    expect(pack.muscleGroups.length).toBeGreaterThan(0);
  });

  it('ne montre rien d’un autre compte', async () => {
    await workout(autre, 1, presse, [{ weightKg: 200, reps: 3 }]);
    const perso = await autre.post('/api/exercises', { name: 'Presse de l’autre', primaryMuscles: ['quads'] });
    const pack = (await mael.get('/api/offline')).body;
    expect(pack.stats).toEqual({});
    expect(pack.recent.items).toEqual([]);
    expect(pack.catalog.some((e: { id: number }) => e.id === perso.body.id)).toBe(false);
    expect(pack.catalog.find((e: { id: number }) => e.id === presse).last).toBeNull();
    expect((await autre.get('/api/offline')).body.catalog.some((e: { id: number }) => e.id === perso.body.id)).toBe(true);
  });
});
