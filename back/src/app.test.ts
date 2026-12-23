import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { listenHost, loadConfig } from './config.js';
import { TEST_ORIGIN, testApp } from './test/app.js';

describe('GET /api/health', () => {
  it('répond ok quand la base répond, sans session', async () => {
    const res = await request(testApp()).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok', db: 'ok' });
  });

  it('répond 503 sans détail quand la base est injoignable', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const app = testApp({
      checkDb: async () => {
        throw new Error('connect ECONNREFUSED 127.0.0.1:5432');
      },
    });
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(503);
    expect(JSON.stringify(res.body)).not.toContain('ECONNREFUSED');
  });

  it('pose les en-têtes de sécurité et masque Express', async () => {
    const res = await request(testApp()).get('/api/health');
    expect(res.headers['x-powered-by']).toBeUndefined();
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['content-security-policy']).toBeDefined();
  });
});

describe('protection par défaut', () => {
  const app = testApp();

  it.each(['/api/me', '/api/inconnue', '/api/workouts'])('GET %s sans session répond 401', async (path) => {
    const res = await request(app).get(path);
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: 'Non connecté' });
  });

  it('refuse une écriture sans en-tête Origin (CSRF)', async () => {
    const res = await request(app).post('/api/auth/login').send({ email: 'a@b.fr', password: 'x' });
    expect(res.status).toBe(403);
  });

  it("refuse une écriture venant d'une autre origine (CSRF)", async () => {
    const res = await request(app)
      .post('/api/auth/logout')
      .set('Origin', 'https://evil.example')
      .set('Cookie', 'sid=abc');
    expect(res.status).toBe(403);
  });

  it('renvoie 400 sans pile sur un JSON mal formé', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .set('Origin', TEST_ORIGIN)
      .set('Content-Type', 'application/json')
      .send('{"oups"');
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: 'Requête invalide' });
  });
});

describe('loadConfig', () => {
  const DATABASE_URL = 'postgres://u:p@localhost:5432/db';

  it('refuse une configuration sans DATABASE_URL', () => {
    expect(() => loadConfig({})).toThrow(/DATABASE_URL/);
  });

  it('applique les valeurs par défaut', () => {
    const config = loadConfig({ DATABASE_URL });
    expect(config.PORT).toBe(3000);
    expect(config.NODE_ENV).toBe('development');
    expect(config.APP_ORIGIN).toBe('http://localhost:5173');
  });

  it('exige APP_ORIGIN en production et la normalise', () => {
    expect(() => loadConfig({ DATABASE_URL, NODE_ENV: 'production' })).toThrow(/APP_ORIGIN/);
    const config = loadConfig({ DATABASE_URL, NODE_ENV: 'production', APP_ORIGIN: 'https://sport.mael-llado.com/' });
    expect(config.APP_ORIGIN).toBe('https://sport.mael-llado.com');
  });
});

describe('listenHost', () => {
  it('limite l\'API à 127.0.0.1 en production', () => {
    expect(listenHost({ NODE_ENV: 'production' })).toBe('127.0.0.1');
  });

  it('écoute sur toutes les interfaces en développement et en test', () => {
    expect(listenHost({ NODE_ENV: 'development' })).toBe('::');
    expect(listenHost({ NODE_ENV: 'test' })).toBe('::');
  });
});
