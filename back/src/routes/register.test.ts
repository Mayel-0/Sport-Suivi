import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { importCatalog } from '../catalog/import.js';
import { users } from '../db/schema.js';
import { TEST_ORIGIN, testApp } from '../test/app.js';
import { testDbUrl, useTestDb } from '../test/db.js';
import { loggedInAs, SOURCE_SAMPLE } from '../test/fixtures.js';

const PASSWORD = 'un-mot-de-passe-solide';
type App = ReturnType<typeof testApp>;

const register = (app: App, body: object) => request(app).post('/api/auth/register').set('Origin', TEST_ORIGIN).send(body);
const sid = (res: request.Response) =>
  ([] as string[]).concat(res.headers['set-cookie'] ?? []).find((c) => c.startsWith('sid='))?.split(';')[0] ?? '';

describe.skipIf(!testDbUrl)('inscription', () => {
  const { db } = useTestDb();

  it('crée le compte, ouvre la session et range le mot de passe haché', async () => {
    const app = testApp({ db });
    const res = await register(app, { email: ' Nouveau@Test.fr ', password: PASSWORD, site: '' });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ email: 'nouveau@test.fr', theme: 'system', restHours: 48 });
    expect(([] as string[]).concat(res.headers['set-cookie'])[0]).toMatch(/HttpOnly.*SameSite=Lax/);

    const me = await request(app).get('/api/me').set('Cookie', sid(res));
    expect(me.body.id).toBe(res.body.id);
    const [row] = await db.select().from(users);
    expect(row.passwordHash).toMatch(/^\$argon2id\$/);
    // Le compte se reconnecte avec le même mot de passe.
    const login = await request(app).post('/api/auth/login').set('Origin', TEST_ORIGIN).send({ email: 'nouveau@test.fr', password: PASSWORD });
    expect(login.status).toBe(200);
  });

  it('un compte créé ne voit rien des autres comptes', async () => {
    const app = testApp({ db });
    await importCatalog(db, SOURCE_SAMPLE);
    const mael = await loggedInAs(db, app, 'mael@test.fr');
    const machine = (await mael.post('/api/exercises', { name: 'Presse de Mael', primaryMuscles: ['chest'] })).body.id as number;
    const seance = randomUUID();
    await mael.post('/api/workouts', { id: seance, startedAt: new Date().toISOString() });

    const cookie = sid(await register(app, { email: 'autre@test.fr', password: PASSWORD }));
    const get = (path: string) => request(app).get(path).set('Cookie', cookie);
    expect((await get('/api/workouts')).body.items).toEqual([]);
    expect((await get(`/api/workouts/${seance}`)).status).toBe(404);
    expect((await get(`/api/exercises/${machine}`)).status).toBe(404);
    expect((await get('/api/exercises?q=presse%20de%20mael')).body.items).toEqual([]);
    const exported = (await get('/api/me/export')).body;
    expect(JSON.stringify(exported)).not.toMatch(/mael@test\.fr|Presse de Mael/);
  });

  it('applique les règles de mot de passe et d’email', async () => {
    const app = testApp({ db });
    expect((await register(app, { email: 'a@test.fr', password: 'trop-court' })).body.error).toBe('Mot de passe : 12 caractères minimum');
    expect((await register(app, { email: 'pas-un-email', password: PASSWORD })).body.error).toBe('Email invalide');
    expect((await register(app, {})).status).toBe(400);
    expect(await db.select().from(users)).toHaveLength(0);
  });

  it('email déjà pris, quelle que soit la casse : 409, sans session', async () => {
    const app = testApp({ db });
    await loggedInAs(db, app, 'mael@test.fr');
    const res = await register(app, { email: 'MAEL@test.fr', password: PASSWORD });
    expect(res.status).toBe(409);
    expect(res.body.error).toBe('Un compte existe déjà avec cet email. Connecte-toi.');
    expect(sid(res)).toBe('');
  });

  it('deux demandes simultanées pour le même email : un seul compte, l’autre reçoit 409', async () => {
    const app = testApp({ db });
    const statuses = (await Promise.all([1, 2, 3].map(() => register(app, { email: 'double@test.fr', password: PASSWORD })))).map((r) => r.status);
    expect(statuses.sort()).toEqual([201, 409, 409]);
    expect(await db.select().from(users)).toHaveLength(1);
  });

  it('plafond atteint : message clair, même pour deux demandes simultanées', async () => {
    const app = testApp({ db, maxUsers: 2 });
    await loggedInAs(db, app, 'mael@test.fr');
    const res = await Promise.all(['a@test.fr', 'b@test.fr'].map((email) => register(app, { email, password: PASSWORD })));
    expect(res.map((r) => r.status).sort()).toEqual([201, 403]);
    expect(res.find((r) => r.status === 403)?.body.error).toBe('Les inscriptions sont complètes pour le moment.');
    expect(await db.select().from(users)).toHaveLength(2);
  });

  it('champ piège rempli : refusé, aucun compte', async () => {
    const app = testApp({ db });
    const res = await register(app, { email: 'robot@test.fr', password: PASSWORD, site: 'https://spam.example' });
    expect(res.status).toBe(400);
    expect(await db.select().from(users)).toHaveLength(0);
  });

  it('refuse une demande venue d’une autre origine', async () => {
    const app = testApp({ db });
    const res = await request(app).post('/api/auth/register').set('Origin', 'https://evil.example').send({ email: 'a@test.fr', password: PASSWORD });
    expect(res.status).toBe(403);
    expect(await db.select().from(users)).toHaveLength(0);
  });

  it('5 comptes par heure et par IP ; les refus ne comptent pas', async () => {
    const app = testApp({ db });
    await loggedInAs(db, app, 'pris@test.fr');
    for (let i = 0; i < 3; i++) expect((await register(app, { email: 'pris@test.fr', password: PASSWORD })).status).toBe(409);
    for (let i = 0; i < 5; i++) expect((await register(app, { email: `ip${i}@test.fr`, password: PASSWORD })).status).toBe(201);
    const res = await register(app, { email: 'ip5@test.fr', password: PASSWORD });
    expect(res.status).toBe(429);
    expect(res.body.error).toMatch(/une heure/);
  });

  it('limite globale par jour', async () => {
    const app = testApp({ db, maxPerDay: 2 });
    for (const email of ['j1@test.fr', 'j2@test.fr']) expect((await register(app, { email, password: PASSWORD })).status).toBe(201);
    const res = await register(app, { email: 'j3@test.fr', password: PASSWORD });
    expect(res.status).toBe(429);
    expect(res.body.error).toMatch(/demain/);
  });
});
