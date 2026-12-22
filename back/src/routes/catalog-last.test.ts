import { randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, it } from 'vitest';
import { importCatalog } from '../catalog/import.js';
import { testApp } from '../test/app.js';
import { testDbUrl, useTestDb } from '../test/db.js';
import { loggedInAs, SOURCE_SAMPLE } from '../test/fixtures.js';

type Client = Awaited<ReturnType<typeof loggedInAs>>;
const daysAgo = (d: number) => new Date(Date.now() - d * 86_400_000).toISOString();

describe.skipIf(!testDbUrl)('catalogue : dernière fois et exercices déjà faits', () => {
  const { db } = useTestDb();
  let app: ReturnType<typeof testApp>;
  let mael: Client;
  let autre: Client;

  const idOf = async (q: string) => (await mael.get(`/api/exercises?q=${q}`)).body.items[0].id as number;
  async function workout(client: Client, days: number, exerciseId: number, sets: object[], finished = true) {
    const id = randomUUID();
    const weId = randomUUID();
    await client.post('/api/workouts', { id, startedAt: daysAgo(days) });
    await client.post(`/api/workouts/${id}/exercises`, { id: weId, exerciseId });
    for (const set of sets) await client.post(`/api/workout-exercises/${weId}/sets`, { id: randomUUID(), ...set });
    if (finished) await client.patch(`/api/workouts/${id}`, { finishedAt: daysAgo(days) });
    return id;
  }

  beforeEach(async () => {
    app = testApp({ db });
    await importCatalog(db, SOURCE_SAMPLE);
    mael = await loggedInAs(db, app, 'mael@test.fr');
    autre = await loggedInAs(db, app, 'autre@test.fr');
  });

  it('meilleure série de la dernière séance terminée ; échauffement et séance en cours ignorés', async () => {
    const pompes = await idOf('pompes');
    const pecDeck = await idOf('pec%20deck');
    await workout(mael, 5, pecDeck, [{ weightKg: 70, reps: 5 }]);
    await workout(mael, 2, pecDeck, [{ weightKg: 90, reps: 3, isWarmup: true }, { weightKg: 60, reps: 8 }, { weightKg: 60, reps: 10 }]);
    await workout(mael, 0, pecDeck, [{ weightKg: 100, reps: 10 }], false);

    const items = (await mael.get('/api/exercises?muscle=chest')).body.items as { id: number; last: unknown }[];
    expect(items[0]).toMatchObject({ id: pecDeck, last: { weightKg: 60, reps: 10 } });
    expect(items.find((e) => e.id === pompes)?.last).toBeNull();
  });

  it('les exercices déjà faits passent en premier, ceux d’un autre compte ne comptent pas', async () => {
    const before = (await mael.get('/api/exercises?muscle=chest')).body.items.map((e: { id: number }) => e.id);
    const lastOne = before.at(-1);
    await workout(mael, 1, lastOne, [{ weightKg: 20, reps: 10 }]);
    await workout(autre, 1, before[1], [{ weightKg: 20, reps: 10 }]);

    const mine = (await mael.get('/api/exercises?muscle=chest')).body.items.map((e: { id: number }) => e.id);
    expect(mine).toEqual([lastOne, ...before.slice(0, -1)]);
    const theirs = (await autre.get('/api/exercises?muscle=chest')).body.items as { id: number; last: unknown }[];
    expect(theirs[0]).toMatchObject({ id: before[1], last: { weightKg: 20, reps: 10 } });
    expect(theirs.find((e) => e.id === lastOne)?.last).toBeNull();
  });

  it('historique : from ne renvoie que les séances commencées depuis la date', async () => {
    const pecDeck = await idOf('pec%20deck');
    await workout(mael, 40, pecDeck, [{ weightKg: 20, reps: 10 }]);
    const recent = await workout(mael, 3, pecDeck, [{ weightKg: 20, reps: 10 }]);
    const res = await mael.get(`/api/workouts?from=${encodeURIComponent(daysAgo(10))}`);
    expect(res.body).toMatchObject({ total: 1, items: [{ id: recent }] });
    expect((await mael.get('/api/workouts?from=hier')).status).toBe(400);
  });
});
