import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { importCatalog } from '../catalog/import.js';
import { testApp, TEST_ORIGIN } from '../test/app.js';
import { testDbUrl, useTestDb } from '../test/db.js';
import { loggedInAs, SOURCE_SAMPLE } from '../test/fixtures.js';

type Client = Awaited<ReturnType<typeof loggedInAs>>;

const DAY1 = '2026-12-01T18:00:00.000Z';
const DAY2 = '2026-12-04T18:00:00.000Z';
const END1 = '2026-12-01T19:00:00.000Z';
const END2 = '2026-12-04T19:00:00.000Z';

describe.skipIf(!testDbUrl)('séances', () => {
  const { db } = useTestDb();
  let app: ReturnType<typeof testApp>;
  let mael: Client;
  let autre: Client;
  let pecDeck: number;
  let pompes: number;

  const exerciseId = async (client: Client, q: string) => (await client.get(`/api/exercises?q=${q}`)).body.items[0].id as number;

  /** Séance avec un exercice : renvoie les ids créés. */
  async function startWorkout(client: Client, exercise: number, startedAt = DAY1) {
    const workoutId = randomUUID();
    const weId = randomUUID();
    expect((await client.post('/api/workouts', { id: workoutId, startedAt })).status).toBe(201);
    expect((await client.post(`/api/workouts/${workoutId}/exercises`, { id: weId, exerciseId: exercise })).status).toBe(201);
    return { workoutId, weId };
  }
  const addSet = (client: Client, weId: string, set: object) => client.post(`/api/workout-exercises/${weId}/sets`, { id: randomUUID(), ...set });
  const stats = async (client: Client, id: number) => (await client.get(`/api/exercises/${id}/stats`)).body;

  beforeEach(async () => {
    app = testApp({ db });
    await importCatalog(db, SOURCE_SAMPLE);
    mael = await loggedInAs(db, app, 'mael@test.fr');
    autre = await loggedInAs(db, app, 'autre@test.fr');
    pecDeck = await exerciseId(mael, 'pec%20deck');
    pompes = await exerciseId(mael, 'pompes');
  });

  it('toutes les routes exigent une session', async () => {
    const id = randomUUID();
    const reqs = [
      request(app).get('/api/workouts'),
      request(app).get(`/api/workouts/${id}`),
      request(app).get(`/api/exercises/${pecDeck}/stats`),
      request(app).post('/api/workouts').set('Origin', TEST_ORIGIN).send({ id, startedAt: DAY1 }),
      request(app).patch(`/api/sets/${id}`).set('Origin', TEST_ORIGIN).send({ reps: 5 }),
      request(app).delete(`/api/workouts/${id}`).set('Origin', TEST_ORIGIN),
    ];
    for (const r of reqs) expect((await r).status).toBe(401);
  });

  it('saisit une séance complète, la relit dans l’ordre puis la termine', async () => {
    const { workoutId, weId } = await startWorkout(mael, pecDeck);
    const pushups = randomUUID();
    await mael.post(`/api/workouts/${workoutId}/exercises`, { id: pushups, exerciseId: pompes });
    expect((await addSet(mael, weId, { weightKg: 40, reps: 12, isWarmup: true })).status).toBe(201);
    const set = await addSet(mael, weId, { weightKg: 52.5, reps: 10 });
    expect(set.body).toEqual({ id: expect.any(String), position: 2, weightKg: 52.5, reps: 10, isWarmup: false, isValidated: true, drops: [] });
    await addSet(mael, pushups, { weightKg: null, reps: 20 });

    const detail = (await mael.get(`/api/workouts/${workoutId}`)).body;
    expect(detail).toMatchObject({ id: workoutId, startedAt: DAY1, finishedAt: null });
    expect(detail.exercises.map((e: { name: string; position: number }) => [e.position, e.name])).toEqual([
      [1, 'Pec deck (butterfly)'],
      [2, 'Pompes'],
    ]);
    expect(detail.exercises[0].sets.map((s: { weightKg: number }) => s.weightKg)).toEqual([40, 52.5]);

    expect((await mael.patch(`/api/workouts/${workoutId}`, { finishedAt: END1, note: 'Bonne séance' })).body).toMatchObject({
      finishedAt: END1,
      note: 'Bonne séance',
    });
    const list = (await mael.get('/api/workouts')).body;
    expect(list).toMatchObject({ total: 1, items: [{ id: workoutId, exerciseCount: 2 }] });
  });

  describe('envois rejoués (hors ligne)', () => {
    it('la même séance, le même exercice et la même série envoyés deux fois n’arrivent qu’une fois', async () => {
      const workout = { id: randomUUID(), startedAt: DAY1 };
      expect((await mael.post('/api/workouts', workout)).status).toBe(201);
      expect((await mael.post('/api/workouts', workout)).status).toBe(200);

      const we = { id: randomUUID(), exerciseId: pecDeck };
      expect((await mael.post(`/api/workouts/${workout.id}/exercises`, we)).status).toBe(201);
      const again = await mael.post(`/api/workouts/${workout.id}/exercises`, we);
      expect(again.status).toBe(200);
      expect(again.body.position).toBe(1);

      const set = { id: randomUUID(), weightKg: 50, reps: 10 };
      expect((await mael.post(`/api/workout-exercises/${we.id}/sets`, set)).status).toBe(201);
      const replay = await mael.post(`/api/workout-exercises/${we.id}/sets`, set);
      expect(replay.status).toBe(200);
      expect(replay.body).toMatchObject({ id: set.id, position: 1 });

      const detail = (await mael.get(`/api/workouts/${workout.id}`)).body;
      expect(detail.exercises).toHaveLength(1);
      expect(detail.exercises[0].sets).toHaveLength(1);
      expect((await mael.get('/api/workouts')).body.total).toBe(1);
    });

    it('un identifiant déjà pris par un autre compte est refusé sans rien révéler', async () => {
      const { workoutId, weId } = await startWorkout(mael, pecDeck);
      const set = { id: randomUUID(), weightKg: 50, reps: 10 };
      await mael.post(`/api/workout-exercises/${weId}/sets`, set);

      const theirs = await startWorkout(autre, pecDeck, DAY2);
      const steal = await autre.post('/api/workouts', { id: workoutId, startedAt: DAY1 });
      expect(steal.status).toBe(409);
      expect(steal.body).toEqual({ error: 'Identifiant déjà utilisé' });
      expect((await autre.post(`/api/workouts/${theirs.workoutId}/exercises`, { id: weId, exerciseId: pecDeck })).status).toBe(409);
      expect((await autre.post(`/api/workout-exercises/${theirs.weId}/sets`, set)).status).toBe(409);
    });
  });

  describe('une seule séance en cours par compte', () => {
    it('une nouvelle séance clôt l’ancienne à sa dernière série : les deux sont gardées', async () => {
      const old = await startWorkout(mael, pecDeck, DAY1);
      const lastSetAt = '2026-12-01T18:40:00.000Z';
      await addSet(mael, old.weId, { weightKg: 50, reps: 10, performedAt: '2026-12-01T18:10:00.000Z' });
      await addSet(mael, old.weId, { weightKg: 50, reps: 8, performedAt: lastSetAt });

      const next = await startWorkout(mael, pecDeck, DAY2);
      expect((await mael.get(`/api/workouts/${old.workoutId}`)).body).toMatchObject({ finishedAt: lastSetAt });
      expect((await mael.get(`/api/workouts/${next.workoutId}`)).body).toMatchObject({ finishedAt: null });
      expect((await mael.get(`/api/workouts/${old.workoutId}`)).body.exercises[0].sets).toHaveLength(2);
      // L'autre compte n'est pas touché.
      const theirs = await startWorkout(autre, pecDeck, DAY2);
      expect((await autre.get(`/api/workouts/${theirs.workoutId}`)).body.finishedAt).toBeNull();
      expect((await mael.get(`/api/workouts/${next.workoutId}`)).body.finishedAt).toBeNull();
    });

    it('sans série, l’ancienne est close à son début', async () => {
      const old = await startWorkout(mael, pecDeck, DAY1);
      await startWorkout(mael, pecDeck, DAY2);
      expect((await mael.get(`/api/workouts/${old.workoutId}`)).body.finishedAt).toBe(DAY1);
    });

    it('rejouer la création d’une séance ne clôt pas celle en cours', async () => {
      const first = { id: randomUUID(), startedAt: DAY1 };
      await mael.post('/api/workouts', first);
      await mael.patch(`/api/workouts/${first.id}`, { finishedAt: END1 });
      const { workoutId } = await startWorkout(mael, pecDeck, DAY2);
      expect((await mael.post('/api/workouts', first)).status).toBe(200);
      expect((await mael.get(`/api/workouts/${workoutId}`)).body.finishedAt).toBeNull();
    });

    it('l’accueil trouve la séance en cours', async () => {
      const done = await startWorkout(mael, pecDeck, DAY1);
      await mael.patch(`/api/workouts/${done.workoutId}`, { finishedAt: END1 });
      const { workoutId } = await startWorkout(mael, pecDeck, DAY2);
      expect((await mael.get('/api/workouts?active=true')).body).toMatchObject({ total: 1, items: [{ id: workoutId }] });
      expect((await autre.get('/api/workouts?active=true')).body.total).toBe(0);
    });
  });

  it('horloge du téléphone décalée : la date est corrigée, jamais refusée', async () => {
    const inTenMinutes = new Date(Date.now() + 10 * 60 * 1000).toISOString();
    const before = Date.now();
    const workoutId = randomUUID();
    const res = await mael.post('/api/workouts', { id: workoutId, startedAt: inTenMinutes });
    expect(res.status).toBe(201);
    const startedAt = new Date(res.body.startedAt).getTime();
    expect(startedAt).toBeGreaterThanOrEqual(before - 1000);
    expect(startedAt).toBeLessThanOrEqual(Date.now());

    const weId = randomUUID();
    await mael.post(`/api/workouts/${workoutId}/exercises`, { id: weId, exerciseId: pecDeck });
    expect((await addSet(mael, weId, { weightKg: 50, reps: 10, performedAt: inTenMinutes })).status).toBe(201);
    // Fin avant le début (horloge en retard) : ramenée au début.
    const finished = await mael.patch(`/api/workouts/${workoutId}`, { finishedAt: '2026-01-01T10:00:00.000Z' });
    expect(finished.status).toBe(200);
    expect(finished.body.finishedAt).toBe(res.body.startedAt);
  });

  describe('isolation entre comptes', () => {
    it('la séance, ses exercices et ses séries d’un autre compte sont introuvables', async () => {
      const { workoutId, weId } = await startWorkout(mael, pecDeck);
      const setId = (await addSet(mael, weId, { weightKg: 50, reps: 10 })).body.id;

      expect((await autre.get(`/api/workouts/${workoutId}`)).status).toBe(404);
      expect((await autre.patch(`/api/workouts/${workoutId}`, { note: 'pirate' })).status).toBe(404);
      expect((await autre.delete(`/api/workouts/${workoutId}`)).status).toBe(404);
      expect((await autre.post(`/api/workouts/${workoutId}/exercises`, { id: randomUUID(), exerciseId: pecDeck })).status).toBe(404);
      expect((await autre.delete(`/api/workout-exercises/${weId}`)).status).toBe(404);
      expect((await addSet(autre, weId, { weightKg: 500, reps: 1 })).status).toBe(404);
      expect((await autre.patch(`/api/sets/${setId}`, { weightKg: 500 })).status).toBe(404);
      expect((await autre.delete(`/api/sets/${setId}`)).status).toBe(404);
      expect((await autre.get('/api/workouts')).body).toEqual({ items: [], total: 0 });

      const detail = (await mael.get(`/api/workouts/${workoutId}`)).body;
      expect(detail.note).toBeNull();
      expect(detail.exercises[0].sets).toEqual([expect.objectContaining({ id: setId, weightKg: 50, reps: 10 })]);
    });

    it('impossible d’ajouter la machine perso d’un autre compte', async () => {
      const perso = await autre.post('/api/exercises', { name: 'Presse de Paul', primaryMuscles: ['quads'] });
      const { workoutId } = await startWorkout(mael, pecDeck);
      const res = await mael.post(`/api/workouts/${workoutId}/exercises`, { id: randomUUID(), exerciseId: perso.body.id });
      expect(res.status).toBe(404);
      expect(res.body).toEqual({ error: 'Exercice introuvable' });
      expect((await mael.get(`/api/exercises/${perso.body.id}/stats`)).status).toBe(404);
    });

    it('les séries d’un autre compte ne comptent pas dans mon PR', async () => {
      const theirs = await startWorkout(autre, pecDeck);
      await addSet(autre, theirs.weId, { weightKg: 200, reps: 1 });
      await autre.patch(`/api/workouts/${theirs.workoutId}`, { finishedAt: END1 });
      expect((await stats(mael, pecDeck)).pr).toBeNull();
    });
  });

  it('refuse les saisies invalides', async () => {
    const { workoutId, weId } = await startWorkout(mael, pecDeck);
    const bad = [
      mael.post('/api/workouts', { id: 'pas-un-uuid', startedAt: DAY1 }),
      mael.post('/api/workouts', { id: randomUUID(), startedAt: '1970-01-01T00:00:00.000Z' }),
      mael.post('/api/workouts', { id: randomUUID(), startedAt: DAY1, userId: autre.user.id }),
      addSet(mael, weId, { weightKg: 50, reps: 0 }),
      addSet(mael, weId, { weightKg: 50.125, reps: 5 }),
      addSet(mael, weId, { weightKg: -5, reps: 5 }),
      addSet(mael, weId, { weightKg: 50, reps: 5, position: 1 }),
      mael.patch(`/api/workouts/${workoutId}`, {}),
    ];
    for (const r of bad) expect((await r).status).toBe(400);
    expect((await mael.get('/api/workouts/pas-un-uuid')).status).toBe(404);
  });

  it('supprimer une séance supprime ses exercices et ses séries', async () => {
    const { workoutId, weId } = await startWorkout(mael, pecDeck);
    await addSet(mael, weId, { weightKg: 50, reps: 10 });
    expect((await mael.delete(`/api/workouts/${workoutId}`)).status).toBe(200);
    expect((await mael.get(`/api/workouts/${workoutId}`)).status).toBe(404);
    expect((await mael.delete(`/api/workouts/${workoutId}`)).status).toBe(404);
  });

  describe('cran de la machine (fiche)', () => {
    it('réglé par compte et par machine, passe avant l’historique ; null le retire', async () => {
      const s1 = await startWorkout(mael, pecDeck, DAY1);
      await addSet(mael, s1.weId, { weightKg: 40, reps: 10 });
      await addSet(mael, s1.weId, { weightKg: 45, reps: 8 });
      await mael.patch(`/api/workouts/${s1.workoutId}`, { finishedAt: END1 });
      expect(await stats(mael, pecDeck)).toMatchObject({ stepKg: 5, incrementKg: null });

      expect((await mael.put(`/api/exercises/${pecDeck}/increment`, { incrementKg: 2.5 })).body).toEqual({ exerciseId: pecDeck, incrementKg: 2.5 });
      expect(await stats(mael, pecDeck)).toMatchObject({ stepKg: 2.5, incrementKg: 2.5 });
      // Une seconde personne ne le voit pas.
      expect(await stats(autre, pecDeck)).toMatchObject({ stepKg: null, incrementKg: null });

      const exported = (await mael.get('/api/me/export')).body;
      expect(exported.machineSettings).toEqual([{ exerciseId: pecDeck, name: expect.any(String), incrementKg: 2.5 }]);
      expect((await autre.get('/api/me/export')).body.machineSettings).toEqual([]);

      await mael.put(`/api/exercises/${pecDeck}/increment`, { incrementKg: null });
      expect(await stats(mael, pecDeck)).toMatchObject({ stepKg: 5, incrementKg: null });
    });

    it('refuse un cran invalide et la machine perso d’un autre compte', async () => {
      const perso = await autre.post('/api/exercises', { name: 'Presse de la salle', equipment: 'machine', primaryMuscles: ['quads'], secondaryMuscles: [] });
      for (const incrementKg of [0, -1, 101, 1.234, 'deux']) expect((await mael.put(`/api/exercises/${pecDeck}/increment`, { incrementKg })).status).toBe(400);
      expect((await mael.put(`/api/exercises/${perso.body.id}/increment`, { incrementKg: 5 })).status).toBe(404);
      expect((await mael.put('/api/exercises/abc/increment', { incrementKg: 5 })).status).toBe(404);
    });
  });

  describe('type de séries', () => {
    it('facultatif, gardé sur la machine et repris la fois suivante ; null le retire', async () => {
      const s1 = await startWorkout(mael, pecDeck, DAY1);
      expect((await mael.patch(`/api/workout-exercises/${s1.weId}`, { setScheme: 'progressif' })).body).toEqual({ id: s1.weId, setScheme: 'progressif' });
      expect((await mael.get(`/api/workouts/${s1.workoutId}`)).body.exercises[0].setScheme).toBe('progressif');
      // Séance pas terminée : pas encore repris.
      expect((await stats(mael, pecDeck)).setScheme).toBeNull();
      await mael.patch(`/api/workouts/${s1.workoutId}`, { finishedAt: END1 });
      expect((await stats(mael, pecDeck)).setScheme).toBe('progressif');

      const s2 = await startWorkout(mael, pecDeck, DAY2);
      await mael.patch(`/api/workout-exercises/${s2.weId}`, { setScheme: null });
      await mael.patch(`/api/workouts/${s2.workoutId}`, { finishedAt: END2 });
      expect((await stats(mael, pecDeck)).setScheme).toBeNull();
      const exported = (await mael.get('/api/me/export')).body;
      expect(exported.workouts.map((w: { exercises: { setScheme: string | null }[] }) => w.exercises[0].setScheme)).toEqual(['progressif', null]);
    });

    it('refuse un type inconnu et la machine d’un autre compte', async () => {
      const { weId } = await startWorkout(mael, pecDeck);
      expect((await mael.patch(`/api/workout-exercises/${weId}`, { setScheme: 'pyramide' })).status).toBe(400);
      expect((await mael.patch(`/api/workout-exercises/${weId}`, {})).status).toBe(400);
      expect((await autre.patch(`/api/workout-exercises/${weId}`, { setScheme: 'constant' })).status).toBe(404);
    });
  });

  describe('drop set (R10)', () => {
    it('une série avec ses baisses ; PR sur le 1er palier, jamais 18 kg × 10', async () => {
      const { workoutId, weId } = await startWorkout(mael, pecDeck);
      const created = await addSet(mael, weId, { weightKg: 18, reps: 8 });
      expect(created.body.drops).toEqual([]);
      const patched = await mael.patch(`/api/sets/${created.body.id}`, { drops: [{ weightKg: 15, reps: 2 }] });
      expect(patched.body).toMatchObject({ weightKg: 18, reps: 8, drops: [{ weightKg: 15, reps: 2 }] });
      await mael.patch(`/api/workouts/${workoutId}`, { finishedAt: END1 });

      const result = await stats(mael, pecDeck);
      expect(result.pr).toMatchObject({ weightKg: 18, reps: 8 });
      expect(result.last.sets).toEqual([{ weightKg: 18, reps: 8, drops: [{ weightKg: 15, reps: 2 }] }]);
      const workout = (await mael.get(`/api/workouts/${workoutId}`)).body;
      expect(workout.exercises[0].sets).toHaveLength(1);
      const exported = (await mael.get('/api/me/export')).body;
      expect(exported.workouts[0].exercises[0].sets[0]).toMatchObject({ weightKg: 18, reps: 8, drops: [{ weightKg: 15, reps: 2 }] });
    });

    it('baisses envoyées avec la série, corrigées puis annulées', async () => {
      const { weId } = await startWorkout(mael, pecDeck);
      const set = (await addSet(mael, weId, { weightKg: 40, reps: 10, drops: [{ weightKg: 32.5, reps: 4 }, { weightKg: 25, reps: 3 }] })).body;
      expect(set.drops).toHaveLength(2);
      expect((await mael.patch(`/api/sets/${set.id}`, { drops: [{ weightKg: 30, reps: 5 }] })).body.drops).toEqual([{ weightKg: 30, reps: 5 }]);
      expect((await mael.patch(`/api/sets/${set.id}`, { drops: [] })).body.drops).toEqual([]);
    });

    it('ancienne version de l’app (sans drops) : la série passe, une correction garde les baisses', async () => {
      const { weId } = await startWorkout(mael, pecDeck);
      const set = (await addSet(mael, weId, { weightKg: 18, reps: 8, isWarmup: false, isValidated: true })).body;
      expect(set.drops).toEqual([]);
      await mael.patch(`/api/sets/${set.id}`, { drops: [{ weightKg: 15, reps: 2 }] });
      const old = await mael.patch(`/api/sets/${set.id}`, { weightKg: 18, reps: 9, isWarmup: false });
      expect(old.body).toMatchObject({ reps: 9, drops: [{ weightKg: 15, reps: 2 }] });
    });

    it('refuse des baisses invalides', async () => {
      const { weId } = await startWorkout(mael, pecDeck);
      const many = Array.from({ length: 6 }, () => ({ weightKg: 10, reps: 1 }));
      for (const drops of [many, [{ weightKg: 10, reps: 0 }], [{ weightKg: 10, reps: 2, extra: 1 }], [{ weightKg: 10.001, reps: 2 }]]) {
        expect((await addSet(mael, weId, { weightKg: 20, reps: 5, drops })).status).toBe(400);
      }
    });
  });

  describe('dernière fois et PR', () => {
    it('hors échauffement, séries validées, séances terminées ; égalité aux répétitions', async () => {
      const s1 = await startWorkout(mael, pecDeck, DAY1);
      await addSet(mael, s1.weId, { weightKg: 90, reps: 5, isWarmup: true });
      await addSet(mael, s1.weId, { weightKg: 95, reps: 5, isValidated: false });
      await addSet(mael, s1.weId, { weightKg: 60, reps: 10 });
      await addSet(mael, s1.weId, { weightKg: 70, reps: 3 });
      await mael.patch(`/api/workouts/${s1.workoutId}`, { finishedAt: END1 });

      const s2 = await startWorkout(mael, pecDeck, DAY2);
      await addSet(mael, s2.weId, { weightKg: 70, reps: 4 });
      // Séance en cours : pas encore comptée.
      expect((await stats(mael, pecDeck)).pr).toMatchObject({ weightKg: 70, reps: 3, workoutId: s1.workoutId });
      await mael.patch(`/api/workouts/${s2.workoutId}`, { finishedAt: END2 });

      const result = await stats(mael, pecDeck);
      expect(result.pr).toEqual({ weightKg: 70, reps: 4, workoutId: s2.workoutId, date: DAY2 });
      expect(result.e1rm).toMatchObject({ weightKg: 60, reps: 10, valueKg: 80 });
      expect(result.last).toMatchObject({ workoutId: s2.workoutId, sets: [{ weightKg: 70, reps: 4 }] });
      expect(result.history.map((h: { workoutId: string }) => h.workoutId)).toEqual([s2.workoutId, s1.workoutId]);
      expect(result.history[1].sets).toEqual([{ weightKg: 60, reps: 10 }, { weightKg: 70, reps: 3 }]);
    });

    it('le PR suit la correction et la suppression d’une série', async () => {
      const { workoutId, weId } = await startWorkout(mael, pecDeck);
      await addSet(mael, weId, { weightKg: 60, reps: 8 });
      const typo = (await addSet(mael, weId, { weightKg: 600, reps: 8 })).body.id;
      await mael.patch(`/api/workouts/${workoutId}`, { finishedAt: END1 });
      expect((await stats(mael, pecDeck)).pr).toMatchObject({ weightKg: 600 });

      expect((await mael.patch(`/api/sets/${typo}`, { weightKg: 65 })).body).toMatchObject({ weightKg: 65 });
      expect((await stats(mael, pecDeck)).pr).toMatchObject({ weightKg: 65, reps: 8 });

      await mael.patch(`/api/sets/${typo}`, { isWarmup: true });
      expect((await stats(mael, pecDeck)).pr).toMatchObject({ weightKg: 60 });

      expect((await mael.delete(`/api/sets/${typo}`)).status).toBe(200);
      expect((await stats(mael, pecDeck)).pr).toMatchObject({ weightKg: 60, reps: 8 });
    });

    it('poids du corps : PR en répétitions', async () => {
      const { workoutId, weId } = await startWorkout(mael, pompes);
      await addSet(mael, weId, { weightKg: null, reps: 25 });
      await addSet(mael, weId, { weightKg: null, reps: 30 });
      await mael.patch(`/api/workouts/${workoutId}`, { finishedAt: END1 });
      const result = await stats(mael, pompes);
      expect(result.pr).toMatchObject({ reps: 30 });
      expect(result.e1rm).toBeNull();
    });

    it('poids du corps avec lest : lest le plus lourd, puis répétitions ; 0 kg = sans lest', async () => {
      const { workoutId, weId } = await startWorkout(mael, pompes);
      const zero = await addSet(mael, weId, { weightKg: 0, reps: 30 });
      expect(zero.body).toMatchObject({ weightKg: null, reps: 30 });
      await addSet(mael, weId, { weightKg: 5, reps: 8 });
      const corrected = await addSet(mael, weId, { weightKg: 5, reps: 6 });
      expect((await mael.patch(`/api/sets/${corrected.body.id}`, { weightKg: 0 })).body).toMatchObject({ weightKg: null });
      await mael.patch(`/api/workouts/${workoutId}`, { finishedAt: END1 });
      expect((await stats(mael, pompes)).pr).toMatchObject({ weightKg: 5, reps: 8 });
    });

    it('charge : 0 kg reste 0 kg', async () => {
      const { weId } = await startWorkout(mael, pecDeck);
      expect((await addSet(mael, weId, { weightKg: 0, reps: 10 })).body).toMatchObject({ weightKg: 0 });
    });

    it('exercice jamais fait : vide', async () => {
      expect(await stats(mael, pecDeck)).toEqual({ last: null, pr: null, e1rm: null, history: [], stepKg: null, incrementKg: null, setScheme: null, muscles: { primary: ['chest'], secondary: ['shoulders'] } });
    });
  });
});
