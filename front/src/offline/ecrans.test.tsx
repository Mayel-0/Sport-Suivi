import { screen } from '@testing-library/react';
import { createStore, set } from 'idb-keyval';
import { describe, expect, it } from 'vitest';
import { ME, mockApi, renderAt } from '../test-utils';
import type { OfflineData } from './local';
import { loadPack } from './pack';

/** Mode avion : toute requête échoue, sauf le compte gardé (localStorage). */
const HORS_LIGNE = { 'GET /api/me': 'network-error' as const };
const idb = createStore('sport-suivi-hors-ligne', 'paquet');

const exo = (id: number, name: string, slug: string) => ({
  id,
  name,
  originalName: null,
  equipment: 'machine',
  equipmentName: 'Machine',
  kind: 'weighted' as const,
  isCustom: false,
  primaryMuscles: [{ slug, name: slug }],
  secondaryMuscles: [],
  portions: [],
  last: null,
});
const DATA: OfflineData = {
  muscleGroups: [{ slug: 'chest', name: 'Pectoraux' }, { slug: 'quads', name: 'Quadriceps' }],
  catalog: [exo(1, 'Presse à pectoraux', 'chest'), exo(2, 'Presse à cuisses', 'quads'), exo(3, 'Pec deck', 'chest')],
  stats: {
    '1': {
      last: { workoutId: 'w0', date: '2026-12-20T18:00:00.000Z', sets: [{ weightKg: 55, reps: 8 }], best: { weightKg: 55, reps: 8 } },
      pr: { workoutId: 'w0', date: '2026-12-20T18:00:00.000Z', weightKg: 55, reps: 8 },
      e1rm: null,
      history: [{ workoutId: 'w0', date: '2026-12-20T18:00:00.000Z', sets: [{ weightKg: 55, reps: 8 }], best: { weightKg: 55, reps: 8 } }],
    },
  },
  recent: { items: [], total: 0 },
  details: [],
  saved: [],
  suggestions: {},
};

async function horsLigneAvecPaquet() {
  localStorage.setItem('sport-suivi:me', JSON.stringify(ME));
  await set('pack', { owner: ME.id, fetchedAt: Date.now(), data: DATA, pending: [] }, idb);
  await loadPack(ME.id);
  return mockApi(HORS_LIGNE);
}

describe('écrans jamais visités, sans réseau', () => {
  it('catalogue : recherche et filtre dans tout le catalogue du téléphone, sans requête', async () => {
    const fetchMock = await horsLigneAvecPaquet();
    renderAt('/exercices?q=presse&muscle=quads');
    expect(await screen.findByText('Presse à cuisses')).toBeInTheDocument();
    expect(screen.queryByText('Presse à pectoraux')).not.toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([url]) => String(url).startsWith('/api/exercises'))).toBe(false);
  });

  it('fiche machine : dernière fois et PR affichés tout de suite, même si le réseau échoue', async () => {
    await horsLigneAvecPaquet();
    renderAt('/exercices/1');
    expect(await screen.findByRole('heading', { name: 'Presse à pectoraux' })).toBeInTheDocument();
    expect((await screen.findAllByText(/55/)).length).toBeGreaterThan(0);
    expect(screen.queryByText(/Performances indisponibles/)).not.toBeInTheDocument();
  });

  it('fiche d’une machine jamais faite : « Première fois », pas d’erreur', async () => {
    await horsLigneAvecPaquet();
    renderAt('/exercices/2');
    expect(await screen.findByRole('heading', { name: 'Presse à cuisses' })).toBeInTheDocument();
    expect((await screen.findAllByText('Première fois')).length).toBe(2);
  });

  it('paquet d’un autre compte : jamais affiché', async () => {
    localStorage.setItem('sport-suivi:me', JSON.stringify(ME));
    await set('pack', { owner: 'quelqu-un-d-autre', fetchedAt: Date.now(), data: DATA, pending: [] }, idb);
    await loadPack(ME.id);
    mockApi(HORS_LIGNE);
    renderAt('/exercices?q=presse');
    expect(await screen.findByRole('alert')).toBeInTheDocument(); // la recherche part au serveur, injoignable
    expect(screen.queryByText('Presse à cuisses')).not.toBeInTheDocument();
  });
});
