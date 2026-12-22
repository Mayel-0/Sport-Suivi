import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { importCatalog } from '../catalog/import.js';
import { testApp } from '../test/app.js';
import { testDbUrl, useTestDb } from '../test/db.js';
import { loggedInAs, SOURCE_SAMPLE } from '../test/fixtures.js';

type Client = Awaited<ReturnType<typeof loggedInAs>>;
const hoursAgo = (h: number) => new Date(Date.now() - h * 3_600_000).toISOString();

describe.skipIf(!testDbUrl)('proposition de séance', () => {
  const { db } = useTestDb();
  let app: ReturnType<typeof testApp>;
  let mael: Client;
  let autre: Client;
  let ids: Record<'pecDeck' | 'pompes' | 'tirage' | 'presse', number>;

  const exerciseId = async (q: string) => (await mael.get(`/api/exercises?q=${q}`)).body.items[0].id as number;

  /** Séance terminée il y a `hours` heures, une série par exercice. */
  async function doWorkout(client: Client, hours: number, exercises: number[], set: object = { weightKg: 50, reps: 10 }) {
    const id = randomUUID();
    await client.post('/api/workouts', { id, startedAt: hoursAgo(hours + 1) });
    for (const exerciseId of exercises) {
      const weId = randomUUID();
      await client.post(`/api/workouts/${id}/exercises`, { id: weId, exerciseId });
      await client.post(`/api/workout-exercises/${weId}/sets`, { id: randomUUID(), ...set });
    }
    await client.patch(`/api/workouts/${id}`, { finishedAt: hoursAgo(hours) });
    return id;
  }
  const suggestion = async (client: Client, query = '') => {
    const res = await client.get(`/api/workouts/suggestion${query}`);
    expect(res.status).toBe(200);
    return res.body;
  };

  beforeEach(async () => {
    app = testApp({ db });
    await importCatalog(db, SOURCE_SAMPLE);
    mael = await loggedInAs(db, app, 'mael@test.fr');
    autre = await loggedInAs(db, app, 'autre@test.fr');
    ids = {
      pecDeck: await exerciseId('pec%20deck'),
      pompes: await exerciseId('pompes'),
      tirage: await exerciseId('rows'),
      presse: await exerciseId('leg%20press'),
    };
  });

  it('exige une session', async () => {
    expect((await request(app).get('/api/workouts/suggestion')).status).toBe(401);
  });

  it('sans historique, demande de choisir le groupe ; le groupe choisi donne des exercices du catalogue', async () => {
    const first = await suggestion(mael);
    expect(first).toMatchObject({ status: 'choose', split: null, exercises: [], restHours: 48 });
    expect(first.splits.map((s: { slug: string }) => s.slug)).toEqual(['push', 'pull', 'legs', 'shoulders_abs']);

    const legs = await suggestion(mael, '?group=legs');
    expect(legs).toMatchObject({ status: 'suggested', split: { slug: 'legs', name: 'Jambes', muscles: expect.arrayContaining(['quads', 'glutes']) } });
    expect(legs.exercises).toEqual([{ id: ids.presse, name: expect.any(String), kind: 'weighted', alreadyDone: false, last: null }]);
  });

  it('après une séance pecs, propose un autre groupe et dit pourquoi', async () => {
    await doWorkout(mael, 2, [ids.pecDeck, ids.pompes]);
    const body = await suggestion(mael);
    expect(body).toMatchObject({
      status: 'suggested',
      split: { slug: 'pull' },
      allRecent: false,
      reason: 'Dos / biceps : pas encore travaillé · complément de Pecs / triceps',
    });
    expect(body.exercises.map((e: { id: number }) => e.id)).toEqual([ids.tirage]);
    expect(body.splits.find((s: { slug: string }) => s.slug === 'push').lastWorkedAt).not.toBeNull();
  });

  it('commence par les exercices déjà faits pour ce groupe', async () => {
    await doWorkout(mael, 24 * 5, [ids.pompes]);
    await doWorkout(mael, 24 * 3, [ids.tirage]);
    await doWorkout(mael, 24 * 2, [ids.presse]);
    await doWorkout(autre, 1, [ids.pecDeck], { weightKg: 90, reps: 8 }); // jamais visible pour Mael
    const push = await suggestion(mael, '?group=push');
    expect(push.exercises[0]).toMatchObject({ id: ids.pompes, alreadyDone: true, last: { reps: 10 } });
    expect(push.exercises.slice(1).every((e: { alreadyDone: boolean; last: unknown }) => !e.alreadyDone && e.last === null)).toBe(true);
  });

  it('écarte les groupes récents et prend celui qui attend depuis le plus longtemps', async () => {
    await doWorkout(mael, 24 * 6, [ids.presse]);
    await doWorkout(mael, 24 * 4, [ids.tirage]);
    await doWorkout(mael, 20, [ids.pecDeck]);
    // Pecs (20 h) écarté ; épaules / abdos, jamais travaillé, attend depuis le plus longtemps.
    const body = await suggestion(mael);
    expect(body).toMatchObject({ split: { slug: 'shoulders_abs' }, reason: 'Épaules / abdos : pas encore travaillé' });
    // Délai réglable : à 0 h, pecs redevient proposable mais attend moins que les autres.
    expect(await suggestion(mael, '?rest=0')).toMatchObject({ split: { slug: 'shoulders_abs' }, restHours: 0 });
  });

  it('séries d’échauffement seules et séance en cours ne comptent pas', async () => {
    await doWorkout(mael, 2, [ids.pecDeck], { weightKg: 20, reps: 10, isWarmup: true });
    await mael.post('/api/workouts', { id: randomUUID(), startedAt: hoursAgo(1) });
    expect((await suggestion(mael)).status).toBe('choose');
  });

  it('supprimer une séance de l’historique corrige la proposition', async () => {
    const id = await doWorkout(mael, 2, [ids.pecDeck]);
    expect((await suggestion(mael)).status).toBe('suggested');
    expect((await mael.delete(`/api/workouts/${id}`)).status).toBe(200);
    expect((await suggestion(mael)).status).toBe('choose');
  });

  it('ne lit que le compte connecté', async () => {
    await doWorkout(autre, 2, [ids.pecDeck]);
    expect((await suggestion(mael)).status).toBe('choose');
    const machine = await autre.post('/api/exercises', { name: 'Tirage perso', equipment: 'machine', primaryMuscles: ['lats'] });
    expect(machine.status).toBe(201);
    const pull = await suggestion(mael, '?group=pull');
    expect(pull.exercises.map((e: { id: number }) => e.id)).not.toContain(machine.body.id);
  });

  it('refuse un groupe ou un délai invalide', async () => {
    for (const query of ['?group=bras', '?rest=-1', '?rest=500', '?rest=abc']) {
      expect((await mael.get(`/api/workouts/suggestion${query}`)).status).toBe(400);
    }
  });
});
