import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { importCatalog } from '../catalog/import.js';
import { savedWorkoutExercises, savedWorkouts, workouts } from '../db/schema.js';
import { testApp } from '../test/app.js';
import { testDbUrl, useTestDb } from '../test/db.js';
import { loggedInAs, SOURCE_SAMPLE } from '../test/fixtures.js';

type Client = Awaited<ReturnType<typeof loggedInAs>>;
const PASSWORD = 'un-mot-de-passe-solide'; // celui de loggedInAs

describe.skipIf(!testDbUrl)('mes séances', () => {
  const { db } = useTestDb();
  let app: ReturnType<typeof testApp>;
  let mael: Client;
  let autre: Client;
  let presse: number;
  let pecDeck: number;
  let pompes: number;

  const idOf = async (q: string) => (await mael.get(`/api/exercises?q=${q}`)).body.items[0].id as number;
  const create = (client: Client, body: object) => client.post('/api/saved-workouts', { id: randomUUID(), name: 'Pecs du jeudi', exerciseIds: [pecDeck, pompes], ...body });

  /** Séance terminée avec ces séries (kg, reps) sur une machine. */
  async function workout(client: Client, exerciseId: number, series: [number | null, number][], extra: object = {}) {
    const id = randomUUID();
    const weId = randomUUID();
    await client.post('/api/workouts', { id, startedAt: new Date(Date.now() - 3_600_000).toISOString(), ...extra });
    await client.post(`/api/workouts/${id}/exercises`, { id: weId, exerciseId });
    for (const [weightKg, reps] of series) await client.post(`/api/workout-exercises/${weId}/sets`, { id: randomUUID(), weightKg, reps });
    await client.patch(`/api/workouts/${id}`, { finishedAt: new Date().toISOString() });
    return id;
  }

  beforeEach(async () => {
    app = testApp({ db });
    await importCatalog(db, SOURCE_SAMPLE);
    mael = await loggedInAs(db, app, 'mael@test.fr');
    autre = await loggedInAs(db, app, 'autre@test.fr');
    [presse, pecDeck, pompes] = [await idOf('presse'), await idOf('pec%20deck'), await idOf('pompes')];
  });

  it('exige une session', async () => {
    expect((await request(app).get('/api/saved-workouts')).status).toBe(401);
  });

  it('crée une séance à l’avance, rejouée sans doublon ; machines dans l’ordre, sans doublon', async () => {
    const id = randomUUID();
    const body = { id, name: '  Pecs du jeudi ', exerciseIds: [pompes, pecDeck, pompes] };
    const first = await mael.post('/api/saved-workouts', body);
    expect(first.status).toBe(201);
    expect(first.body).toMatchObject({ id, name: 'Pecs du jeudi', isFavorite: false, lastDoneAt: null });
    expect(first.body.exercises.map((e: { exerciseId: number }) => e.exerciseId)).toEqual([pompes, pecDeck]);
    expect(first.body.exercises[1]).toMatchObject({ picto: 'ecarte', last: null, stepKg: null });
    expect((await mael.post('/api/saved-workouts', body)).status).toBe(200); // envoi hors ligne répété
    expect((await mael.get('/api/saved-workouts')).body.items).toHaveLength(1);
  });

  it('valide le corps : nom vide, champ inconnu, trop de machines, machine inconnue', async () => {
    expect((await create(mael, { name: '   ' })).status).toBe(400);
    expect((await create(mael, { userId: autre.user.id })).status).toBe(400);
    expect((await create(mael, { exerciseIds: Array.from({ length: 21 }, () => pecDeck) })).status).toBe(400);
    expect((await create(mael, { exerciseIds: [999999] })).status).toBe(404);
  });

  it('renomme, met en favori, change les machines, supprime ; favorites d’abord', async () => {
    const a = (await create(mael, { name: 'A' })).body;
    const b = (await create(mael, { name: 'B' })).body;
    expect((await mael.patch(`/api/saved-workouts/${a.id}`, { isFavorite: true, name: 'Dos lourd' })).body).toMatchObject({ isFavorite: true, name: 'Dos lourd' });
    expect((await mael.get('/api/saved-workouts')).body.items.map((s: { id: string }) => s.id)).toEqual([a.id, b.id]);
    const changed = await mael.patch(`/api/saved-workouts/${b.id}`, { exerciseIds: [presse] });
    expect(changed.body.exercises.map((e: { exerciseId: number }) => e.exerciseId)).toEqual([presse]);
    expect((await mael.patch(`/api/saved-workouts/${b.id}`, {})).status).toBe(400);
    expect((await mael.delete(`/api/saved-workouts/${b.id}`)).status).toBe(200);
    expect((await mael.get('/api/saved-workouts')).body.items).toHaveLength(1);
    expect((await mael.delete(`/api/saved-workouts/${b.id}`)).status).toBe(404);
  });

  it('séance du jour gardée puis refaite : date et scores de la dernière fois, cran de la machine', async () => {
    const today = await workout(mael, presse, [[100, 10], [105, 8]]);
    const saved = (await mael.post('/api/saved-workouts', { id: randomUUID(), name: 'Jambes', exerciseIds: [presse], fromWorkoutId: today })).body;
    expect(saved.lastDoneAt).not.toBeNull();
    expect(saved.exercises[0]).toMatchObject({ last: { weightKg: 105, reps: 8 }, stepKg: 5 });

    await workout(mael, presse, [[110, 6], [112.5, 5]], { savedWorkoutId: saved.id });
    const [again] = (await mael.get('/api/saved-workouts')).body.items;
    expect(again.exercises[0]).toMatchObject({ last: { weightKg: 112.5, reps: 5 }, stepKg: 2.5 });
    expect(new Date(again.lastDoneAt).getTime()).toBeGreaterThanOrEqual(new Date(saved.lastDoneAt).getTime());
    // Supprimer la séance gardée ne touche pas aux séances faites.
    await mael.delete(`/api/saved-workouts/${saved.id}`);
    expect((await mael.get(`/api/workouts/${today}`)).status).toBe(200);
  });

  it('un compte ne voit, ne modifie ni ne relie jamais la séance gardée d’un autre', async () => {
    const mine = (await create(mael, {})).body;
    expect((await autre.get('/api/saved-workouts')).body.items).toEqual([]);
    expect((await autre.patch(`/api/saved-workouts/${mine.id}`, { name: 'Volée' })).status).toBe(404);
    expect((await autre.delete(`/api/saved-workouts/${mine.id}`)).status).toBe(404);
    expect((await autre.post('/api/saved-workouts', { id: mine.id, name: 'Même id', exerciseIds: [] })).status).toBe(409);
    // Séance de l'autre lancée « depuis » ma séance gardée : le lien est ignoré.
    const theirs = await workout(autre, pecDeck, [[50, 10]], { savedWorkoutId: mine.id });
    const [row] = await db.select({ saved: workouts.savedWorkoutId }).from(workouts).where(eq(workouts.id, theirs));
    expect(row.saved).toBeNull();
    // Garder « ma » séance du jour depuis l'autre compte ne relie rien.
    const myWorkout = await workout(mael, pecDeck, [[50, 10]]);
    await autre.post('/api/saved-workouts', { id: randomUUID(), name: 'Essai', exerciseIds: [pecDeck], fromWorkoutId: myWorkout });
    const [mineRow] = await db.select({ saved: workouts.savedWorkoutId }).from(workouts).where(eq(workouts.id, myWorkout));
    expect(mineRow.saved).toBeNull();
    // Une machine perso de l'autre ne peut pas entrer dans ma séance gardée.
    const machine = (await autre.post('/api/exercises', { name: 'Presse de l’autre', equipment: 'machine', primaryMuscles: ['quads'] })).body.id;
    expect((await mael.patch(`/api/saved-workouts/${mine.id}`, { exerciseIds: [machine] })).status).toBe(404);
    expect((await mael.get('/api/saved-workouts')).body.items[0].name).toBe('Pecs du jeudi');
  });

  it('dans l’export du compte, et effacée avec le compte', async () => {
    const mine = (await create(mael, { isFavorite: true })).body;
    const theirs = (await create(autre, { name: 'À l’autre' })).body;
    const { body } = await mael.get('/api/me/export');
    expect(body.version).toBe(4);
    expect(body.savedWorkouts).toEqual([
      expect.objectContaining({ id: mine.id, name: 'Pecs du jeudi', isFavorite: true, exercises: [expect.objectContaining({ position: 1, exerciseId: pecDeck }), expect.objectContaining({ position: 2, exerciseId: pompes })] }),
    ]);

    expect((await mael.delete('/api/me').send({ password: PASSWORD })).status).toBe(200);
    expect(await db.select().from(savedWorkouts).where(eq(savedWorkouts.id, mine.id))).toEqual([]);
    expect(await db.select().from(savedWorkoutExercises).where(eq(savedWorkoutExercises.savedWorkoutId, mine.id))).toEqual([]);
    expect((await autre.get('/api/saved-workouts')).body.items.map((s: { id: string }) => s.id)).toEqual([theirs.id]);
  });
});
