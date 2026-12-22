import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Suggestion } from '../api';
import { loggedIn, renderAt, type Reply } from '../test-utils';
import { readState } from '../workout/store';

const SPLITS: Suggestion['splits'] = [
  { slug: 'push', name: 'Pecs / triceps', lastWorkedAt: '2026-12-22T10:00:00.000Z' },
  { slug: 'pull', name: 'Dos / biceps', lastWorkedAt: null },
  { slug: 'legs', name: 'Jambes', lastWorkedAt: null },
  { slug: 'shoulders_abs', name: 'Épaules / abdos', lastWorkedAt: null },
];
const PULL: Suggestion = {
  status: 'suggested',
  split: { slug: 'pull', name: 'Dos / biceps' },
  reason: 'Dos / biceps : pas encore travaillé · complément de Pecs / triceps',
  allRecent: false,
  restHours: 48,
  exercises: [
    { id: 3, name: 'Tirage horizontal', kind: 'weighted', alreadyDone: true },
    { id: 4, name: 'Curl haltères', kind: 'weighted', alreadyDone: false },
  ],
  splits: SPLITS,
};
const LEGS: Suggestion = { ...PULL, split: { slug: 'legs', name: 'Jambes' }, reason: 'Votre choix. Jambes : pas encore travaillé', exercises: [{ id: 1, name: 'Presse', kind: 'weighted', alreadyDone: false }] };
const CHOOSE: Suggestion = { ...PULL, status: 'choose', split: null, reason: 'Première séance : choisissez le groupe à travailler.', exercises: [] };

const ok = (body: unknown): Reply => ({ status: 200, body });
const home = (suggestion: Reply, extra: Record<string, Reply> = {}) => {
  loggedIn({
    'GET /api/workouts?active=true&limit=1': ok({ items: [], total: 0 }),
    'GET /api/workouts/suggestion': suggestion,
    'GET /api/workouts/suggestion?group=legs': ok(LEGS),
    'GET /api/workouts/suggestion?group=pull': ok(PULL),
    ...extra,
  });
  renderAt('/');
};
const proposal = () => screen.findByRole('region', { name: /^Séance proposée/ });

afterEach(() => vi.unstubAllGlobals());

describe('séance proposée sur l’accueil', () => {
  it('affiche le groupe et la raison ; l’accepter ouvre la séance avec ses exercices', async () => {
    home(ok(PULL));
    const card = within(await proposal());
    expect(card.getByRole('heading', { name: 'Séance proposée : Dos / biceps' })).toBeInTheDocument();
    expect(card.getByText(PULL.reason)).toBeInTheDocument();
    expect(card.getByText(/Curl haltères/)).toHaveTextContent('(nouveau)');

    fireEvent.click(card.getByRole('button', { name: 'Commencer : Dos / biceps' }));
    await screen.findByRole('button', { name: 'Terminer' }); // écran de séance
    const { active } = await readState();
    expect(active!.exercises.map((e) => [e.exerciseId, e.name])).toEqual([
      [3, 'Tirage horizontal'],
      [4, 'Curl haltères'],
    ]);
  });

  it('retirer un exercice tient en un geste et il n’est pas dans la séance', async () => {
    home(ok(PULL));
    const card = within(await proposal());
    fireEvent.click(card.getByRole('button', { name: 'Retirer Curl haltères' }));
    expect(card.queryByText(/Curl haltères/)).toBeNull();
    fireEvent.click(card.getByRole('button', { name: 'Commencer : Dos / biceps' }));
    await screen.findByRole('button', { name: 'Terminer' }); // écran de séance
    expect((await readState()).active!.exercises.map((e) => e.exerciseId)).toEqual([3]);
  });

  it('changer de groupe tient en un geste', async () => {
    home(ok(PULL));
    const others = within(await screen.findByRole('group', { name: 'Autre groupe' }));
    expect(others.queryByRole('button', { name: 'Dos / biceps' })).toBeNull();
    fireEvent.click(others.getByRole('button', { name: 'Jambes' }));
    expect(await screen.findByRole('heading', { name: 'Séance proposée : Jambes' })).toBeInTheDocument();
    expect(screen.getByText(/Presse/)).toBeInTheDocument();
  });

  it('la refuser laisse une séance libre, et la proposition se revoit en un geste', async () => {
    home(ok(PULL));
    fireEvent.click(within(await proposal()).getByRole('button', { name: 'Pas aujourd’hui' }));
    expect(screen.queryByRole('region', { name: /^Séance proposée/ })).toBeNull();
    expect(screen.getByRole('button', { name: 'Commencer une séance' })).toBeEnabled();
    fireEvent.click(screen.getByRole('button', { name: 'Revoir la proposition' }));
    expect(await proposal()).toBeInTheDocument();
  });

  it('sans historique, demande le groupe puis le propose', async () => {
    home(ok(CHOOSE));
    expect(await screen.findByRole('heading', { name: 'Quel groupe aujourd’hui ?' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Commencer :/ })).toBeNull();
    fireEvent.click(within(screen.getByRole('group', { name: 'Choisir le groupe' })).getByRole('button', { name: 'Dos / biceps' }));
    expect(await proposal()).toHaveTextContent('Tirage horizontal');
  });

  it('sans réseau, la dernière proposition reçue reste affichée et s’accepte', async () => {
    home(ok(PULL));
    await proposal();
    await waitFor(async () => expect((await readState()).suggestion?.split?.slug).toBe('pull'));
    cleanup();

    home('network-error', { 'GET /api/workouts?active=true&limit=1': 'network-error' });
    const card = within(await proposal());
    expect(card.getByRole('status')).toHaveTextContent('Hors ligne : dernière proposition reçue.');
    expect(card.getByRole('button', { name: 'Jambes' })).toBeDisabled();
    fireEvent.click(card.getByRole('button', { name: 'Commencer : Dos / biceps' }));
    await screen.findByRole('button', { name: 'Terminer' }); // écran de séance
    expect((await readState()).active!.exercises).toHaveLength(2);
  });

  it('sans réseau ni proposition gardée : le dit, la séance libre reste possible', async () => {
    home('network-error');
    expect(await screen.findByRole('alert')).toHaveTextContent('Proposition indisponible. Pas de connexion réseau.');
    expect(screen.getByRole('button', { name: 'Commencer une séance' })).toBeEnabled();
  });
});
