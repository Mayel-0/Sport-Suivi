import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { importCatalog } from '../catalog/import.js';
import { exerciseSettings, exercises, sessions, users, workouts } from '../db/schema.js';
import { testApp, TEST_ORIGIN } from '../test/app.js';
import { testDbUrl, useTestDb } from '../test/db.js';
import { loggedInAs, SOURCE_SAMPLE } from '../test/fixtures.js';

type Client = Awaited<ReturnType<typeof loggedInAs>>;
const PASSWORD = 'un-mot-de-passe-solide'; // celui de loggedInAs
const hoursAgo = (h: number) => new Date(Date.now() - h * 3_600_000).toISOString();

describe.skipIf(!testDbUrl)('compte', () => {
  const { db } = useTestDb();
  let app: ReturnType<typeof testApp>;
  let mael: Client;
  let autre: Client;
  let pecDeck: number;

  /** Séance terminée avec une machine perso et une série : renvoie les ids. */
  async function seed(client: Client, machineName: string) {
    const machine = (await client.post('/api/exercises', { name: machineName, equipment: 'machine', primaryMuscles: ['chest'] })).body.id as number;
    const workoutId = randomUUID();
    await client.post('/api/workouts', { id: workoutId, startedAt: hoursAgo(3), note: `note de ${machineName}` });
    for (const exerciseId of [pecDeck, machine]) {
      const weId = randomUUID();
      await client.post(`/api/workouts/${workoutId}/exercises`, { id: weId, exerciseId });
      await client.post(`/api/workout-exercises/${weId}/sets`, { id: randomUUID(), weightKg: 50, reps: 10 });
    }
    await client.patch(`/api/workouts/${workoutId}`, { finishedAt: hoursAgo(2) });
    return { machine, workoutId };
  }

  beforeEach(async () => {
    app = testApp({ db });
    await importCatalog(db, SOURCE_SAMPLE);
    mael = await loggedInAs(db, app, 'mael@test.fr');
    autre = await loggedInAs(db, app, 'autre@test.fr');
    pecDeck = (await mael.get('/api/exercises?q=pec%20deck')).body.items[0].id;
  });

  describe('repos entre deux séances d’un groupe', () => {
    it('48 h par défaut, enregistré dans le compte, utilisé par la proposition', async () => {
      expect((await mael.get('/api/me')).body.restHours).toBe(48);
      expect((await mael.get('/api/workouts/suggestion')).body.restHours).toBe(48);

      expect((await mael.patch('/api/me', { restHours: 72 })).body).toMatchObject({ restHours: 72, theme: 'system' });
      expect((await mael.get('/api/me')).body.restHours).toBe(72);
      expect((await mael.get('/api/workouts/suggestion')).body.restHours).toBe(72);
      // Le paramètre d'URL reste prioritaire ; l'autre compte n'est pas touché.
      expect((await mael.get('/api/workouts/suggestion?rest=24')).body.restHours).toBe(24);
      expect((await autre.get('/api/me')).body.restHours).toBe(48);
    });

    it('refuse une valeur hors bornes ou non entière, et un corps vide', async () => {
      for (const restHours of [-1, 169, 12.5, '48']) expect((await mael.patch('/api/me', { restHours })).status).toBe(400);
      expect((await mael.patch('/api/me', {})).status).toBe(400);
      expect((await mael.get('/api/me')).body.restHours).toBe(48);
    });
  });

  describe('export', () => {
    it('contient tout le compte, sans mot de passe ni session, et rien d’un autre compte', async () => {
      const mine = await seed(mael, 'Presse Bordeaux');
      const theirs = await seed(autre, 'Machine de l’autre');

      const res = await mael.get('/api/me/export');
      expect(res.status).toBe(200);
      expect(res.headers['content-disposition']).toMatch(/^attachment; filename="sport-suivi-\d{4}-\d{2}-\d{2}\.json"$/);
      expect(res.headers['cache-control']).toBe('no-store');
      const data = res.body;
      expect(data).toMatchObject({ format: 'sport-suivi-export', version: 4, account: { email: 'mael@test.fr', theme: 'system', restHours: 48 } });
      expect(data.customExercises).toEqual([expect.objectContaining({ id: mine.machine, name: 'Presse Bordeaux', primaryMuscles: ['chest'] })]);
      expect(data.workouts).toHaveLength(1);
      expect(data.workouts[0]).toMatchObject({ id: mine.workoutId, note: 'note de Presse Bordeaux' });
      expect(data.workouts[0].exercises.map((e: { exerciseId: number }) => e.exerciseId)).toEqual([pecDeck, mine.machine]);
      expect(data.workouts[0].exercises[0].sets).toEqual([expect.objectContaining({ position: 1, weightKg: 50, reps: 10, isWarmup: false })]);

      const text = JSON.stringify(data);
      for (const leak of ['autre@test.fr', theirs.workoutId, 'Machine de l’autre', 'argon2', 'passwordHash', 'tokenHash']) expect(text).not.toContain(leak);
    });

    it('compte vide : export valide et vide', async () => {
      const { body } = await mael.get('/api/me/export');
      expect(body).toMatchObject({ customExercises: [], workouts: [] });
    });

    it('exige une session', async () => {
      expect((await request(app).get('/api/me/export')).status).toBe(401);
    });
  });

  describe('suppression du compte', () => {
    const remove = (client: Client, body: object) => client.delete('/api/me').send(body);

    it('mauvais mot de passe : refusée, rien n’est effacé', async () => {
      await seed(mael, 'Presse Bordeaux');
      const res = await remove(mael, { password: 'pas-le-bon-mot-de-passe' });
      expect(res.status).toBe(403);
      expect(res.body).toEqual({ error: 'Mot de passe incorrect' });
      expect((await remove(mael, {})).status).toBe(400);
      expect((await mael.get('/api/me')).status).toBe(200);
      expect((await mael.get('/api/workouts')).body.total).toBe(1);
    });

    it('bon mot de passe : tout le compte est effacé en base, l’autre compte est intact', async () => {
      const mine = await seed(mael, 'Presse Bordeaux');
      const theirs = await seed(autre, 'Machine de l’autre');
      await mael.put(`/api/exercises/${pecDeck}/increment`, { incrementKg: 2.5 });
      await autre.put(`/api/exercises/${pecDeck}/increment`, { incrementKg: 5 });

      const res = await remove(mael, { password: PASSWORD });
      expect(res.status).toBe(200);
      expect(res.headers['set-cookie']?.[0]).toMatch(/^sid=;/);
      expect((await mael.get('/api/me')).status).toBe(401);

      expect(await db.select().from(users).where(eq(users.id, mael.user.id))).toEqual([]);
      expect(await db.select().from(sessions).where(eq(sessions.userId, mael.user.id))).toEqual([]);
      expect(await db.select().from(workouts).where(eq(workouts.id, mine.workoutId))).toEqual([]);
      expect(await db.select().from(exercises).where(eq(exercises.id, mine.machine))).toEqual([]);
      expect(await db.select().from(exerciseSettings).where(eq(exerciseSettings.userId, mael.user.id))).toEqual([]);
      expect((await autre.get(`/api/exercises/${pecDeck}/stats`)).body.incrementKg).toBe(5);

      expect((await autre.get('/api/me')).status).toBe(200);
      expect((await autre.get(`/api/workouts/${theirs.workoutId}`)).body.exercises).toHaveLength(2);
      expect((await autre.get(`/api/exercises/${theirs.machine}`)).status).toBe(200);
      // Le catalogue commun reste.
      expect((await autre.get(`/api/exercises/${pecDeck}`)).status).toBe(200);
    });

    it('bloque après 5 mauvais mots de passe, même avec le bon ensuite ; l’autre compte n’est pas bloqué', async () => {
      for (let i = 0; i < 5; i++) expect((await remove(mael, { password: `mauvais-${i}-mot-de-passe` })).status).toBe(403);
      expect((await remove(mael, { password: PASSWORD })).status).toBe(429);
      expect((await mael.get('/api/me')).status).toBe(200);
      expect((await remove(autre, { password: PASSWORD })).status).toBe(200);
    });

    it('exige une session et la même origine', async () => {
      expect((await request(app).delete('/api/me').set('Origin', TEST_ORIGIN).send({ password: PASSWORD })).status).toBe(401);
      expect((await request(app).delete('/api/me').send({ password: PASSWORD })).status).toBe(403);
    });
  });
});
