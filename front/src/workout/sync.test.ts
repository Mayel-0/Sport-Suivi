import { afterEach, describe, expect, it, vi } from 'vitest';
import { DELAI_REQUETE_MS } from '../api';
import { readState, transact } from './store';
import { adoptUser, flush } from './sync';

/** Serveur muet : la requête ne répond jamais, seule la coupure (AbortSignal) la termine. */
const muet = vi.fn((_url: string, init?: RequestInit) => new Promise<Response>((_ok, ko) => init?.signal?.addEventListener('abort', () => ko(new DOMException('coupée', 'AbortError')))));
const SERIE = { id: 'op1', method: 'POST' as const, path: '/workout-exercises/we1/sets', body: { id: 'set1', weightKg: 60, reps: 10 } };

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('file d’envoi, serveur muet', () => {
  it('une série coupée au bout de 10 s reste dans la file, puis part une seule fois avec le même identifiant', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    await transact((s) => ({ ...s, owner: 'u1', outbox: [SERIE] }));
    vi.stubGlobal('fetch', muet);
    const premier = adoptUser('u1');
    await premier;
    await vi.advanceTimersByTimeAsync(DELAI_REQUETE_MS);
    expect((await readState()).outbox).toEqual([SERIE]); // rien de perdu

    // Le serveur répond de nouveau : la même requête repart, puis quitte la file.
    const envoi = vi.fn(async () => new Response(JSON.stringify({ id: 'set1' }), { status: 201, headers: { 'Content-Type': 'application/json' } }));
    vi.stubGlobal('fetch', envoi);
    await flush();
    expect(envoi).toHaveBeenCalledTimes(1);
    expect(JSON.parse(String((envoi.mock.calls[0] as unknown as [string, RequestInit])[1].body))).toEqual(SERIE.body);
    expect((await readState()).outbox).toEqual([]);
  });
});

describe('file d’envoi, séance gardée supprimée ailleurs', () => {
  it('modifier une séance gardée qui n’existe plus (404) ne bloque pas les séries derrière', async () => {
    const patch = { id: 'op0', method: 'PATCH' as const, path: '/saved-workouts/s1', body: { isFavorite: true } };
    await transact((s) => ({ ...s, owner: 'u1', blocked: null, outbox: [patch, SERIE] }));
    const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
    vi.stubGlobal('fetch', vi.fn(async (url: string) => (url.includes('saved-workouts') ? json(404, { error: 'Séance gardée introuvable' }) : json(201, { id: 'set1' }))));
    await adoptUser('u1'); // lance l'envoi
    await vi.waitFor(async () => expect((await readState()).outbox).toEqual([]));
    expect((await readState()).blocked).toBeNull();
  });
});
