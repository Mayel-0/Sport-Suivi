import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { createApp } from './app.js';
import { loadConfig } from './config.js';

describe('GET /api/health', () => {
  it('répond ok quand la base répond', async () => {
    const app = createApp({ checkDb: async () => {} });
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok', db: 'ok' });
  });

  it('répond 503 sans détail quand la base est injoignable', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const app = createApp({
      checkDb: async () => {
        throw new Error('connect ECONNREFUSED 127.0.0.1:5432');
      },
    });
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(503);
    expect(JSON.stringify(res.body)).not.toContain('ECONNREFUSED');
  });

  it('pose les en-têtes de sécurité et masque Express', async () => {
    const res = await request(createApp({ checkDb: async () => {} })).get('/api/health');
    expect(res.headers['x-powered-by']).toBeUndefined();
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['content-security-policy']).toBeDefined();
  });
});

describe('erreurs', () => {
  const app = createApp({ checkDb: async () => {} });

  it('renvoie 404 JSON sur une route API inconnue', async () => {
    const res = await request(app).get('/api/inconnue');
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: 'Ressource introuvable' });
  });

  it('renvoie 400 sans pile sur un JSON mal formé', async () => {
    const res = await request(app)
      .post('/api/health')
      .set('Content-Type', 'application/json')
      .send('{"oups"');
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: 'Requête invalide' });
  });
});

describe('loadConfig', () => {
  it('refuse une configuration sans DATABASE_URL', () => {
    expect(() => loadConfig({})).toThrow(/DATABASE_URL/);
  });

  it('applique les valeurs par défaut', () => {
    const config = loadConfig({ DATABASE_URL: 'postgres://u:p@localhost:5432/db' });
    expect(config.PORT).toBe(3000);
    expect(config.NODE_ENV).toBe('development');
  });
});
