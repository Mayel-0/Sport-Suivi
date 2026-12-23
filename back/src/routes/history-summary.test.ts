import { randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, it } from 'vitest';
import { importCatalog } from '../catalog/import.js';
import { testApp } from '../test/app.js';
import { testDbUrl, useTestDb } from '../test/db.js';
import { loggedInAs, SOURCE_SAMPLE } from '../test/fixtures.js';

type Client = Awaited<ReturnType<typeof loggedInAs>>;
type Set = { weightKg: number | null; reps: number; isWarmup?: boolean };
const daysAgo = (d: number, h = 0) => new Date(Date.now() - (d * 24 + h) * 3_600_000).toISOString();

describe.skipIf(!testDbUrl)('historique : groupe travaillé et PR battu', () => {
  const { db } = useTestDb();
  let app: ReturnType<typeof testApp>;
  let mael: Client;
  let autre: Client;
  let pecDeck: number;
  let tirage: number;

  /** Séance il y a `days` jours ; terminée sauf `open`. Renvoie l'id et les ids de séries. */
  async function workout(client: Client, days: number, exercises: [number, Set[]][], open = false) {
    const id = randomUUID();
    const setIds: string[] = [];
    await client.post('/api/workouts', { id, startedAt: daysAgo(days, 1) });
    for (const [exerciseId, sets] of exercises) {
      const weId = randomUUID();
      await client.post(`/api/workouts/${id}/exercises`, { id: weId, exerciseId });
      for (const set of sets) {
        const setId = randomUUID();
        setIds.push(setId);
        await client.post(`/api/workout-exercises/${weId}/sets`, { id: setId, isWarmup: false, ...set });
      }
    }
    if (!open) await client.patch(`/api/workouts/${id}`, { finishedAt: daysAgo(days) });
    return { id, setIds };
  }
  const list = async (client: Client, query = '') => {
    const items = (await client.get(`/api/workouts${query}`)).body.items as { id: string; split: { slug: string; name: string } | null; hasPr: boolean }[];
    return Object.fromEntries(items.map((w) => [w.id, { split: w.split?.slug ?? null, hasPr: w.hasPr }]));
  };

  beforeEach(async () => {
    app = testApp({ db });
    await importCatalog(db, SOURCE_SAMPLE);
    mael = await loggedInAs(db, app, 'mael@test.fr');
    autre = await loggedInAs(db, app, 'autre@test.fr');
    pecDeck = (await mael.get('/api/exercises?q=pec%20deck')).body.items[0].id;
    tirage = (await mael.get('/api/exercises?q=rows')).body.items[0].id;
  });

  it('groupe de chaque séance ; PR seulement quand le record d’avant est battu', async () => {
    const first = await workout(mael, 10, [[pecDeck, [{ weightKg: 50, reps: 10 }]]]);
    const heavier = await workout(mael, 8, [[pecDeck, [{ weightKg: 55, reps: 8 }]]]);
    const lighter = await workout(mael, 6, [[pecDeck, [{ weightKg: 50, reps: 12 }]]]);
    const sameWeightMoreReps = await workout(mael, 4, [[pecDeck, [{ weightKg: 55, reps: 9 }]]]);
    const newExercise = await workout(mael, 2, [[tirage, [{ weightKg: 40, reps: 10 }]]]);

    expect(await list(mael)).toEqual({
      [first.id]: { split: 'push', hasPr: false }, // première fois : rien à battre
      [heavier.id]: { split: 'push', hasPr: true },
      [lighter.id]: { split: 'push', hasPr: false },
      [sameWeightMoreReps.id]: { split: 'push', hasPr: true },
      [newExercise.id]: { split: 'pull', hasPr: false },
    });
    const [item] = (await mael.get('/api/workouts?limit=1')).body.items;
    expect(item).toMatchObject({ split: { slug: 'pull', name: 'Dos / biceps' }, hasPr: false });
  });

  it('page suivante : le PR se compare aussi aux séances hors de la page', async () => {
    await workout(mael, 6, [[pecDeck, [{ weightKg: 50, reps: 10 }]]]);
    const pr = await workout(mael, 4, [[pecDeck, [{ weightKg: 60, reps: 5 }]]]);
    await workout(mael, 2, [[pecDeck, [{ weightKg: 40, reps: 10 }]]]);
    expect(await list(mael, '?limit=1&offset=1')).toEqual({ [pr.id]: { split: 'push', hasPr: true } });
  });

  it('échauffements, séries non validées et séance en cours ne font pas de PR', async () => {
    await workout(mael, 6, [[pecDeck, [{ weightKg: 50, reps: 10 }]]]);
    const warmup = await workout(mael, 4, [[pecDeck, [{ weightKg: 80, reps: 10, isWarmup: true }, { weightKg: 45, reps: 10 }]]]);
    const open = await workout(mael, 0, [[pecDeck, [{ weightKg: 90, reps: 3 }]]], true);
    expect(await list(mael)).toMatchObject({ [warmup.id]: { hasPr: false }, [open.id]: { split: 'push', hasPr: false } });
  });

  it('séance vide ou sans série : pas de groupe', async () => {
    const empty = await workout(mael, 2, []);
    const noSet = await workout(mael, 1, [[pecDeck, []]]);
    expect(await list(mael)).toEqual({ [empty.id]: { split: null, hasPr: false }, [noSet.id]: { split: null, hasPr: false } });
  });

  it('supprimer la série du PR retire le PR de la séance', async () => {
    await workout(mael, 6, [[pecDeck, [{ weightKg: 50, reps: 10 }]]]);
    const pr = await workout(mael, 4, [[pecDeck, [{ weightKg: 45, reps: 10 }, { weightKg: 60, reps: 5 }]]]);
    expect((await list(mael))[pr.id].hasPr).toBe(true);
    expect((await mael.delete(`/api/sets/${pr.setIds[1]}`)).status).toBe(200);
    expect((await list(mael))[pr.id].hasPr).toBe(false);
  });

  it('les records d’un autre compte ne comptent jamais', async () => {
    await workout(autre, 8, [[pecDeck, [{ weightKg: 100, reps: 10 }]]]);
    await workout(mael, 6, [[pecDeck, [{ weightKg: 50, reps: 10 }]]]);
    const pr = await workout(mael, 4, [[pecDeck, [{ weightKg: 55, reps: 10 }]]]);
    const theirs = await workout(autre, 2, [[pecDeck, [{ weightKg: 60, reps: 10 }]]]);
    expect((await list(mael))[pr.id].hasPr).toBe(true);
    expect(await list(autre)).toMatchObject({ [theirs.id]: { hasPr: false } });
    expect(Object.keys(await list(autre))).toHaveLength(2);
  });
});
