import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { importCatalog } from '../catalog/import.js';
import { testApp } from '../test/app.js';
import { testDbUrl, useTestDb } from '../test/db.js';
import { loggedInAs, NO_PROFILE, SOURCE_SAMPLE } from '../test/fixtures.js';

const PERSO = { name: 'Presse, salle de Bordeaux', equipment: 'machine', primaryMuscles: ['quads'], secondaryMuscles: ['glutes'] };
const names = (res: request.Response) => (res.body.items as { name: string }[]).map((e) => e.name);

describe.skipIf(!testDbUrl)('catalogue', () => {
  const { db } = useTestDb();
  let app: ReturnType<typeof testApp>;
  let mael: Awaited<ReturnType<typeof loggedInAs>>;
  let autre: Awaited<ReturnType<typeof loggedInAs>>;

  beforeEach(async () => {
    app = testApp({ db });
    await importCatalog(db, SOURCE_SAMPLE);
    mael = await loggedInAs(db, app, 'mael@test.fr');
    autre = await loggedInAs(db, app, 'autre@test.fr');
  });

  it('toutes les routes exigent une session', async () => {
    for (const path of ['/api/muscle-groups', '/api/exercises', '/api/exercises/1']) {
      expect((await request(app).get(path)).status).toBe(401);
    }
    expect((await request(app).post('/api/exercises').set('Origin', 'http://localhost:5173').send(PERSO)).status).toBe(401);
  });

  it('liste les groupes musculaires en français, dans l’ordre, avec leur code', async () => {
    const res = await mael.get('/api/muscle-groups');
    expect(res.body).toHaveLength(16);
    expect(res.body[0]).toEqual({ slug: 'chest', name: 'Pectoraux' });
  });

  it('« presse » trouve la presse à cuisses, sans tenir compte des accents ni de la casse', async () => {
    expect(names(await mael.get('/api/exercises?q=presse'))).toEqual(['Presse à cuisses']);
    expect(names(await mael.get('/api/exercises?q=PRESSE%20CUISSE'))).toEqual(['Presse à cuisses']);
    expect(names(await mael.get('/api/exercises?q=%C3%A9cart%C3%A9'))).toEqual([]);
    expect(names(await mael.get('/api/exercises?q=leg%20press'))).toEqual(['Presse à cuisses']);
    expect(names(await mael.get('/api/exercises?q=%25'))).toEqual([]);
  });

  it('filtre par muscle principal : traduits d’abord, noms anglais ensuite', async () => {
    const res = await mael.get('/api/exercises?muscle=chest');
    expect(names(res)).toEqual(['Pec deck (butterfly)', 'Pompes', 'Svend Press']);
    expect(res.body.total).toBe(3);
    expect(res.body.items[0]).toMatchObject({
      originalName: 'Butterfly',
      equipment: 'machine',
      equipmentName: 'Machine',
      kind: 'weighted',
      isCustom: false,
      primaryMuscles: [{ slug: 'chest', name: 'Pectoraux' }],
      secondaryMuscles: [{ slug: 'shoulders', name: 'Épaules' }],
      picto: 'ecarte',
    });
    // Exercice sans dessin relu : pas de picto (repli neutre côté front, jamais un dessin faux).
    expect(res.body.items.find((e: { name: string }) => e.name === 'Svend Press').picto).toBeNull();
  });

  it('filtre sur plusieurs muscles : l’un d’eux suffit (groupe « Dos » de la feuille d’ajout)', async () => {
    const res = await mael.get('/api/exercises?muscle=lats,traps,lower_back');
    expect(names(res)).toEqual(['Tirage horizontal à la poulie']);
    expect(names(await mael.get('/api/exercises?muscle=chest,quads'))).toHaveLength(4);
    expect((await mael.get('/api/exercises?muscle=chest,pecs')).status).toBe(400);
  });

  it('sans recherche : machines déjà faites, puis exercices courants, puis le reste (jamais « Barre au front » en tête)', async () => {
    const extra = [
      { id: 'Lying_Triceps_Press', name: 'Lying Triceps Press', category: 'strength', equipment: 'e-z curl bar', primaryMuscles: ['triceps'], secondaryMuscles: [] },
      { id: 'Barbell_Curl', name: 'Barbell Curl', category: 'strength', equipment: 'barbell', primaryMuscles: ['biceps'], secondaryMuscles: [] },
    ];
    await importCatalog(db, [...SOURCE_SAMPLE, ...extra]);
    // Rangés par place (polyarticulaires des 4 groupes d'abord), pas par ordre alphabétique.
    const courants = ['Presse à cuisses', 'Tirage horizontal à la poulie', 'Pec deck (butterfly)', 'Pompes'];
    expect(names(await mael.get('/api/exercises'))).toEqual([...courants, 'Barre au front', 'Curl à la barre', 'Svend Press']);

    const curl = (await mael.get('/api/exercises?q=curl')).body.items[0].id;
    const id = randomUUID();
    const weId = randomUUID();
    await mael.post('/api/workouts', { id, startedAt: new Date(Date.now() - 60_000).toISOString() });
    await mael.post(`/api/workouts/${id}/exercises`, { id: weId, exerciseId: curl });
    await mael.post(`/api/workout-exercises/${weId}/sets`, { id: randomUUID(), weightKg: 30, reps: 10 });
    await mael.patch(`/api/workouts/${id}`, { finishedAt: new Date().toISOString() });
    expect(names(await mael.get('/api/exercises'))[0]).toBe('Curl à la barre');
  });

  it('filtre par matériel et pagine', async () => {
    expect(names(await mael.get('/api/exercises?equipment=body_only'))).toEqual(['Pompes']);
    const page = await mael.get('/api/exercises?limit=2&offset=2');
    expect(page.body.items).toHaveLength(2);
    expect(page.body.total).toBe(5);
  });

  it('refuse un filtre inconnu ou une pagination hors limites', async () => {
    for (const qs of ['muscle=pecs', 'equipment=laser', 'limit=0', 'limit=101', 'offset=-1']) {
      expect((await mael.get(`/api/exercises?${qs}`)).status).toBe(400);
    }
  });

  it('donne la fiche d’un exercice avec muscles principaux et secondaires', async () => {
    const [rowing] = (await mael.get('/api/exercises?q=tirage')).body.items;
    const res = await mael.get(`/api/exercises/${rowing.id}`);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      name: 'Tirage horizontal à la poulie',
      primaryMuscles: [{ slug: 'traps', name: 'Trapèzes' }, { slug: 'lats', name: 'Grand dorsal' }],
      secondaryMuscles: [{ slug: 'shoulders', name: 'Épaules' }, { slug: 'biceps', name: 'Biceps' }],
      portions: [
        { slug: 'back_thickness', name: 'Dos en épaisseur', role: 'primary' },
        { slug: 'shoulders_rear', name: 'Épaule arrière', role: 'secondary' },
        { slug: 'back_width', name: 'Dos en largeur', role: 'secondary' },
      ],
    });
    expect((await mael.get('/api/exercises/999999')).status).toBe(404);
    expect((await mael.get('/api/exercises/abc')).status).toBe(404);
  });

  describe('machines perso', () => {
    it('crée une machine rattachée au compte, listée en premier', async () => {
      const res = await mael.post('/api/exercises', PERSO);
      expect(res.status).toBe(201);
      expect(res.body).toMatchObject({
        name: PERSO.name,
        originalName: null,
        isCustom: true,
        kind: 'weighted',
        primaryMuscles: [{ slug: 'quads', name: 'Quadriceps' }],
        secondaryMuscles: [{ slug: 'glutes', name: 'Fessiers' }],
      });
      expect(names(await mael.get('/api/exercises?q=presse'))).toEqual([PERSO.name, 'Presse à cuisses']);
    });

    it('un compte ne voit jamais les machines d’un autre (liste, recherche, fiche)', async () => {
      const { body: machine } = await mael.post('/api/exercises', PERSO);
      expect(names(await autre.get('/api/exercises?q=presse'))).toEqual(['Presse à cuisses']);
      expect(names(await autre.get('/api/exercises?muscle=quads'))).not.toContain(PERSO.name);
      expect((await autre.get('/api/exercises?limit=100')).body.total).toBe(5);
      expect((await autre.get(`/api/exercises/${machine.id}`)).status).toBe(404);
      expect((await mael.get(`/api/exercises/${machine.id}`)).status).toBe(200);
    });

    it('ne laisse pas choisir le propriétaire ni la source', async () => {
      const forged = await autre.post('/api/exercises', { ...PERSO, ownerId: mael.user.id });
      expect(forged.status).toBe(400);
      expect((await autre.post('/api/exercises', { ...PERSO, source: 'free-exercise-db' })).status).toBe(400);
    });

    it('valide le corps de la requête', async () => {
      const invalid = [
        { ...PERSO, name: '  ' },
        { ...PERSO, name: 'x'.repeat(81) },
        { ...PERSO, primaryMuscles: [] },
        { ...PERSO, primaryMuscles: ['pecs'] },
        { ...PERSO, equipment: 'laser' },
        { ...PERSO, secondaryMuscles: ['quads'] },
      ];
      for (const body of invalid) expect((await mael.post('/api/exercises', body)).status).toBe(400);
    });

    it('classe une machine au poids du corps et dédoublonne les muscles', async () => {
      const res = await mael.post('/api/exercises', { name: 'Dips salle', equipment: 'body_only', primaryMuscles: ['triceps', 'triceps'] });
      expect(res.body).toMatchObject({ kind: 'bodyweight', primaryMuscles: [{ slug: 'triceps' }], secondaryMuscles: [] });
    });
  });
});

describe.skipIf(!testDbUrl)('préférence de thème', () => {
  const { db } = useTestDb();

  it('enregistre le thème dans le compte et le renvoie avec /api/me', async () => {
    const app = testApp({ db });
    const mael = await loggedInAs(db, app, 'mael@test.fr');
    const autre = await loggedInAs(db, app, 'autre@test.fr');
    expect((await mael.get('/api/me')).body.theme).toBe('system');

    const res = await mael.patch('/api/me', { theme: 'dark' });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ id: mael.user.id, email: 'mael@test.fr', theme: 'dark', restHours: 48, ...NO_PROFILE });
    expect((await mael.get('/api/me')).body.theme).toBe('dark');
    expect((await autre.get('/api/me')).body.theme).toBe('system');
  });

  it('refuse une valeur inconnue, un autre champ et une requête sans session', async () => {
    const app = testApp({ db });
    const mael = await loggedInAs(db, app, 'mael@test.fr');
    expect((await mael.patch('/api/me', { theme: 'rose' })).status).toBe(400);
    expect((await mael.patch('/api/me', { theme: 'dark', email: 'pirate@test.fr' })).status).toBe(400);
    expect((await request(app).patch('/api/me').set('Origin', 'http://localhost:5173').send({ theme: 'dark' })).status).toBe(401);
    expect((await request(app).patch('/api/me').send({ theme: 'dark' })).status).toBe(403);
  });
});
