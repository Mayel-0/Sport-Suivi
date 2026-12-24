import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createSession } from '../auth/sessions.js';
import { createUser, setPassword } from '../auth/users.js';
import { sessions } from '../db/schema.js';
import { TEST_ORIGIN, testApp } from '../test/app.js';
import { testDbUrl, useTestDb } from '../test/db.js';
import { NO_PROFILE } from '../test/fixtures.js';

const EMAIL = 'mael@test.fr';
const PASSWORD = 'un-mot-de-passe-solide';

describe.skipIf(!testDbUrl)('connexion', () => {
  const { db } = useTestDb();

  const login = (app: ReturnType<typeof testApp>, body: object) =>
    request(app).post('/api/auth/login').set('Origin', TEST_ORIGIN).send(body);

  const sessionCookie = (res: request.Response) => {
    const raw = ([] as string[]).concat(res.headers['set-cookie'] ?? []);
    return raw.find((c) => c.startsWith('sid=')) ?? '';
  };

  it('connecte, puis reconnaît la session sur une nouvelle requête (rechargement)', async () => {
    const app = testApp({ db });
    const user = await createUser(db, EMAIL, PASSWORD);

    const res = await login(app, { email: 'Mael@Test.fr ', password: PASSWORD });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ id: user.id, email: EMAIL, theme: 'system', restHours: 48, ...NO_PROFILE });

    const cookie = sessionCookie(res);
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/SameSite=Lax/);
    expect(cookie).not.toMatch(/Secure/);

    const me = await request(app).get('/api/me').set('Cookie', cookie.split(';')[0]);
    expect(me.status).toBe(200);
    expect(me.body).toEqual({ id: user.id, email: EMAIL, theme: 'system', restHours: 48, ...NO_PROFILE });
  });

  it('stocke le jeton haché, jamais en clair', async () => {
    const app = testApp({ db });
    await createUser(db, EMAIL, PASSWORD);
    const token = sessionCookie(await login(app, { email: EMAIL, password: PASSWORD })).split(';')[0].slice(4);
    const [row] = await db.select().from(sessions);
    expect(row.tokenHash).not.toBe(token);
    expect(row.tokenHash).toHaveLength(64);
  });

  it('pose un cookie Secure en production', async () => {
    const app = testApp({ db, nodeEnv: 'production' });
    await createUser(db, EMAIL, PASSWORD);
    expect(sessionCookie(await login(app, { email: EMAIL, password: PASSWORD }))).toMatch(/Secure/);
  });

  it("répond le même message pour un mauvais mot de passe et un email inconnu", async () => {
    const app = testApp({ db });
    await createUser(db, EMAIL, PASSWORD);
    const wrong = await login(app, { email: EMAIL, password: 'mauvais' });
    const unknown = await login(app, { email: 'inconnu@test.fr', password: 'mauvais' });
    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(wrong.body).toEqual(unknown.body);
    expect(sessionCookie(wrong)).toBe('');
  });

  it('refuse un corps invalide', async () => {
    const res = await login(testApp({ db }), { email: 'pas-un-email' });
    expect(res.status).toBe(400);
  });

  it('refuse un jeton inconnu ou une session expirée', async () => {
    const app = testApp({ db });
    const user = await createUser(db, EMAIL, PASSWORD);
    expect((await request(app).get('/api/me').set('Cookie', 'sid=faux')).status).toBe(401);

    const { token } = await createSession(db, user.id);
    await db.update(sessions).set({ expiresAt: new Date(Date.now() - 1000) });
    expect((await request(app).get('/api/me').set('Cookie', `sid=${token}`)).status).toBe(401);
  });

  it('déconnecte : la session est supprimée et le cookie effacé', async () => {
    const app = testApp({ db });
    await createUser(db, EMAIL, PASSWORD);
    const cookie = sessionCookie(await login(app, { email: EMAIL, password: PASSWORD })).split(';')[0];

    const out = await request(app).post('/api/auth/logout').set('Origin', TEST_ORIGIN).set('Cookie', cookie);
    expect(out.status).toBe(204);
    expect(sessionCookie(out)).toMatch(/Expires=Thu, 01 Jan 1970/);
    expect(await db.select().from(sessions)).toHaveLength(0);
    expect((await request(app).get('/api/me').set('Cookie', cookie)).status).toBe(401);
  });

  it('bloque un email après 5 échecs, même avec le bon mot de passe ensuite', async () => {
    const app = testApp({ db });
    await createUser(db, EMAIL, PASSWORD);
    for (let i = 0; i < 5; i++) expect((await login(app, { email: EMAIL, password: 'mauvais' })).status).toBe(401);
    const blocked = await login(app, { email: EMAIL.toUpperCase(), password: PASSWORD });
    expect(blocked.status).toBe(429);
  });

  it('bloque une IP après 20 échecs, quel que soit l’email', async () => {
    const app = testApp({ db });
    for (let i = 0; i < 20; i++) await login(app, { email: `x${i}@test.fr`, password: 'mauvais' });
    expect((await login(app, { email: 'autre@test.fr', password: 'mauvais' })).status).toBe(429);
  });

  it('changer le mot de passe ferme les sessions ouvertes', async () => {
    const app = testApp({ db });
    await createUser(db, EMAIL, PASSWORD);
    const cookie = sessionCookie(await login(app, { email: EMAIL, password: PASSWORD })).split(';')[0];

    expect(await setPassword(db, EMAIL, 'un-autre-mot-de-passe')).toBe(true);
    expect((await request(app).get('/api/me').set('Cookie', cookie)).status).toBe(401);
    expect((await login(app, { email: EMAIL, password: 'un-autre-mot-de-passe' })).status).toBe(200);
  });
});
