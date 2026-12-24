import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { bodyWeights } from '../db/schema.js';
import { logSafe } from '../errors.js';
import { testApp } from '../test/app.js';
import { testDbUrl, useTestDb } from '../test/db.js';
import { loggedInAs } from '../test/fixtures.js';

type Client = Awaited<ReturnType<typeof loggedInAs>>;
const PASSWORD = 'un-mot-de-passe-solide'; // celui de loggedInAs
const today = () => new Date().toISOString().slice(0, 10);

describe.skipIf(!testDbUrl)('profil (ticket 15)', () => {
  const { db } = useTestDb();
  let app: ReturnType<typeof testApp>;
  let mael: Client;
  let autre: Client;

  beforeEach(async () => {
    app = testApp({ db });
    mael = await loggedInAs(db, app, 'mael@test.fr');
    autre = await loggedInAs(db, app, 'autre@test.fr');
  });

  describe('réponses de /bienvenue', () => {
    it('vides par défaut, enregistrées, effacées par null, sans toucher l’autre compte', async () => {
      expect((await mael.get('/api/me')).body).toMatchObject({ goal: null, intensity: null, level: null, heightCm: null });

      const saved = await mael.patch('/api/me', { goal: 'strength', intensity: 'hard', level: 'beginner', heightCm: 178 });
      expect(saved.status).toBe(200);
      expect(saved.body).toMatchObject({ goal: 'strength', intensity: 'hard', level: 'beginner', heightCm: 178, restHours: 48 });
      expect(saved.body).not.toHaveProperty('passwordHash');
      expect((await mael.get('/api/me')).body).toMatchObject({ goal: 'strength', level: 'beginner', heightCm: 178 });

      expect((await mael.patch('/api/me', { level: null, heightCm: null })).body).toMatchObject({ goal: 'strength', level: null, heightCm: null });
      expect((await autre.get('/api/me')).body).toMatchObject({ goal: null, intensity: null, level: null, heightCm: null });
    });

    it('refuse une valeur inconnue ou hors bornes', async () => {
      for (const body of [{ goal: 'regime' }, { intensity: 5 }, { level: 'expert' }, { heightCm: 99 }, { heightCm: 251 }, { heightCm: 178.5 }, { heightCm: '178' }]) {
        expect((await mael.patch('/api/me', body)).status, JSON.stringify(body)).toBe(400);
      }
      expect((await mael.get('/api/me')).body).toMatchObject({ goal: null, heightCm: null });
    });
  });

  describe('poids', () => {
    it('ajoute, liste du plus récent au plus ancien, corrige et supprime', async () => {
      const first = await mael.post('/api/me/weights', { weightKg: 80.04, measuredOn: '2026-12-01' });
      expect(first.status).toBe(201);
      expect(first.body).toEqual({ id: expect.any(String), measuredOn: '2026-12-01', weightKg: 80 });
      const second = await mael.post('/api/me/weights', { weightKg: 79.5 });
      expect(second.body.measuredOn).toBe(today());

      expect((await mael.get('/api/me/weights')).body.items.map((w: { weightKg: number }) => w.weightKg)).toEqual([79.5, 80]);

      const fixed = await mael.patch(`/api/me/weights/${first.body.id}`, { weightKg: 81.2, measuredOn: '2026-11-30' });
      expect(fixed.body).toMatchObject({ weightKg: 81.2, measuredOn: '2026-11-30' });

      expect((await mael.delete(`/api/me/weights/${second.body.id}`)).status).toBe(204);
      expect((await mael.get('/api/me/weights')).body.items).toEqual([{ id: first.body.id, measuredOn: '2026-11-30', weightKg: 81.2 }]);
    });

    it('vérifie les bornes côté serveur', async () => {
      const bad = [{ weightKg: 19.9 }, { weightKg: 300.1 }, { weightKg: '80' }, {}, { weightKg: 80, measuredOn: '1999-12-31' }, { weightKg: 80, measuredOn: '2999-01-01' }, { weightKg: 80, measuredOn: '2026-13-01' }, { weightKg: 80, note: 'x' }];
      for (const body of bad) expect((await mael.post('/api/me/weights', body)).status, JSON.stringify(body)).toBe(400);
      const { body } = await mael.post('/api/me/weights', { weightKg: 80 });
      expect((await mael.patch(`/api/me/weights/${body.id}`, {})).status).toBe(400);
      expect((await mael.patch(`/api/me/weights/${body.id}`, { weightKg: 5 })).status).toBe(400);
      expect((await mael.patch('/api/me/weights/pas-un-id', { weightKg: 80 })).status).toBe(404);
    });

    it('un compte ne voit, ne corrige ni ne supprime les mesures d’un autre', async () => {
      const { body: mesure } = await mael.post('/api/me/weights', { weightKg: 80 });
      await autre.post('/api/me/weights', { weightKg: 60 });

      expect((await autre.get('/api/me/weights')).body.items.map((w: { weightKg: number }) => w.weightKg)).toEqual([60]);
      expect((await autre.patch(`/api/me/weights/${mesure.id}`, { weightKg: 50 })).status).toBe(404);
      expect((await autre.delete(`/api/me/weights/${mesure.id}`)).status).toBe(404);
      expect((await autre.delete(`/api/me/weights/${randomUUID()}`)).status).toBe(404);
      expect((await mael.get('/api/me/weights')).body.items).toEqual([mesure]);
    });

    it('les mesures et les réponses sont dans l’export, et partent avec le compte', async () => {
      await mael.patch('/api/me', { goal: 'muscle', heightCm: 178 });
      await mael.post('/api/me/weights', { weightKg: 80, measuredOn: '2026-12-01' });
      await autre.post('/api/me/weights', { weightKg: 60 });

      const exported = (await mael.get('/api/me/export')).body;
      expect(exported.version).toBe(4);
      expect(exported.account).toMatchObject({ goal: 'muscle', intensity: null, level: null, heightCm: 178 });
      expect(exported.bodyWeights).toEqual([{ measuredOn: '2026-12-01', weightKg: 80 }]);

      expect((await mael.delete('/api/me').send({ password: PASSWORD })).status).toBe(200);
      expect(await db.select().from(bodyWeights).where(eq(bodyWeights.userId, mael.user.id))).toEqual([]);
      expect(await db.select().from(bodyWeights).where(eq(bodyWeights.userId, autre.user.id))).toHaveLength(1);
    });

    it('une erreur de la base ne met pas les valeurs dans les journaux', async () => {
      const logs = vi.spyOn(console, 'error').mockImplementation(() => {});
      try {
        // Contourne la validation pour provoquer un refus de la base (contrainte de bornes).
        await db.insert(bodyWeights).values({ userId: mael.user.id, weightKg: 987.6, measuredOn: '2026-12-01' });
      } catch (err) {
        const line = String(logSafe(err));
        expect(line).toContain('body_weights_range');
        expect(line).not.toContain('987');
      } finally {
        logs.mockRestore();
      }
      expect.assertions(2);
    });
  });
});
