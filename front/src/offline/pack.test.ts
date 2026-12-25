import { createStore, get, set } from 'idb-keyval';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { forgetAccount } from '../auth';
import { addPendingWorkout, adoptPackOwner, loadPack, offlineView, refreshPack } from './pack';
import type { OfflineData } from './local';

const idb = createStore('sport-suivi-hors-ligne', 'paquet');
const DATA: OfflineData = { muscleGroups: [], catalog: [], stats: {}, recent: { items: [], total: 0 }, details: [], saved: [], suggestions: {} };
const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });
const stored = () => get<{ owner: string; data: OfflineData | null }>('pack', idb);

afterEach(() => vi.unstubAllGlobals());

describe('paquet hors ligne rattaché au compte', () => {
  it('reçu du serveur en une requête, gardé dans IndexedDB, relu au démarrage pour le même compte', async () => {
    const fetchMock = vi.fn(async () => json(DATA));
    vi.stubGlobal('fetch', fetchMock);
    await adoptPackOwner('u1');
    await refreshPack({ force: true });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String((fetchMock.mock.calls[0] as unknown as [string])[0])).toBe('/api/offline');
    expect((await stored())?.owner).toBe('u1');

    await loadPack('u1');
    expect(offlineView()).toEqual(DATA);
  });

  it('jamais montré à un autre compte : relu par un autre, il est effacé', async () => {
    await set('pack', { owner: 'u1', fetchedAt: 1, data: DATA, pending: [] }, idb);
    await loadPack('u2');
    expect(offlineView()).toBeNull();
    expect(await stored()).toBeUndefined();

    await set('pack', { owner: 'u1', fetchedAt: 1, data: DATA, pending: [] }, idb);
    await loadPack('u1');
    await adoptPackOwner('u2'); // session vérifiée pour un autre compte
    expect(offlineView()).toBeNull();
    expect(await stored()).toBeUndefined();
  });

  it('effacé à la déconnexion (et donc à la suppression du compte)', async () => {
    await set('pack', { owner: 'u1', fetchedAt: 1, data: DATA, pending: [] }, idb);
    await loadPack('u1');
    vi.stubGlobal('caches', { delete: vi.fn(async () => true) });
    await forgetAccount();
    expect(offlineView()).toBeNull();
    expect(await stored()).toBeUndefined();
  });

  it('pas deux paquets à moins d’une minute, sauf forcé ; un échec garde l’ancien', async () => {
    const fetchMock = vi.fn(async () => json(DATA));
    vi.stubGlobal('fetch', fetchMock);
    await adoptPackOwner('u1');
    await refreshPack({ force: true });
    await refreshPack();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new TypeError('réseau'))));
    await refreshPack({ force: true });
    expect(offlineView()).toEqual(DATA);
  });

  it('téléphone plein : la séance terminée reste comptée, rien ne casse', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json(DATA)));
    await adoptPackOwner('u1');
    await refreshPack({ force: true });
    const plein = vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementationOnce(() => {
      throw new DOMException('plein', 'QuotaExceededError');
    });
    const workout = { id: 'w1', startedAt: '2026-12-25T18:00:00.000Z', exercises: [] };
    await addPendingWorkout({ workout, finishedAt: '2026-12-25T19:00:00.000Z' });
    plein.mockRestore();
    expect(offlineView()?.recent.items[0]?.id).toBe('w1'); // en mémoire : comptée tout de suite
    const disque = await get<{ data: unknown; pending: unknown[] }>('pack', idb);
    expect(disque?.data).toBeNull(); // le gros catalogue laisse la place
    expect(disque?.pending).toHaveLength(1); // la séance locale, elle, est gardée
  });
});
