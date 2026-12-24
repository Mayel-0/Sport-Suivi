import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Workout, WorkoutPage } from '../api';
import { loggedIn, renderAt, type Reply } from '../test-utils';

const W1 = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const W2 = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const summary = (id: string, startedAt: string, finishedAt: string | null, exerciseCount: number, hasPr = false) => ({
  id,
  startedAt,
  finishedAt,
  note: null,
  exerciseCount,
  split: { slug: 'push' as const, name: 'Pecs / triceps' },
  hasPr,
});
const PAGE: WorkoutPage = {
  items: [summary(W2, '2026-12-20T17:00:00.000Z', '2026-12-20T18:05:00.000Z', 3, true), summary(W1, '2026-12-18T17:00:00.000Z', '2026-12-18T17:45:00.000Z', 1)],
  total: 2,
};
const DETAIL: Workout = {
  id: W2,
  startedAt: '2026-12-20T17:00:00.000Z',
  finishedAt: '2026-12-20T18:05:00.000Z',
  note: 'Bonne séance',
  exercises: [
    {
      id: 'we1',
      exerciseId: 7,
      position: 1,
      name: 'Pec deck',
      kind: 'weighted',
      sets: [
        { id: 's1', position: 1, weightKg: 30, reps: 12, isWarmup: true, isValidated: true },
        { id: 's2', position: 2, weightKg: 60, reps: 10, isWarmup: false, isValidated: true },
        { id: 's3', position: 3, weightKg: 60, reps: 8, isWarmup: false, isValidated: false },
      ],
    },
  ],
};
const ok = (body: unknown): Reply => ({ status: 200, body });
const rows = () => within(screen.getByRole('list', { name: 'Séances passées' })).getAllByRole('listitem');

afterEach(() => vi.unstubAllGlobals());

describe('historique', () => {
  it('liste les séances par date, la plus récente d’abord, avec un lien vers le détail', async () => {
    loggedIn({ 'GET /api/workouts?limit=20&offset=0': ok(PAGE) });
    renderAt('/historique');
    await waitFor(() => expect(rows()).toHaveLength(2));
    const links = rows().map((li) => within(li).getByRole('link'));
    expect(links.map((l) => l.getAttribute('href'))).toEqual([`/historique/${W2}`, `/historique/${W1}`]);
    expect(rows()[0]).toHaveTextContent(/^20 dim\. déc\. Pecs \/ triceps PR battu$/);
    expect(rows()[1]).toHaveTextContent(/^18 ven\. déc\. Pecs \/ triceps$/);
    expect(screen.queryByRole('button', { name: 'Voir plus' })).toBeNull();
  });

  it('charge la page suivante avec « Voir plus »', async () => {
    loggedIn({
      'GET /api/workouts?limit=20&offset=0': ok({ items: [PAGE.items[0]], total: 2 }),
      'GET /api/workouts?limit=20&offset=1': ok({ items: [PAGE.items[1]], total: 2 }),
    });
    renderAt('/historique');
    fireEvent.click(await screen.findByRole('button', { name: 'Voir plus' }));
    await waitFor(() => expect(rows()).toHaveLength(2));
    expect(screen.queryByRole('button', { name: 'Voir plus' })).toBeNull();
  });

  it('sans séance : le dit et propose d’en commencer une', async () => {
    loggedIn({ 'GET /api/workouts?limit=20&offset=0': ok({ items: [], total: 0 }) });
    renderAt('/historique');
    expect(await screen.findByText('Pas encore de séance')).toBeInTheDocument();
    expect(screen.getByText('Ta première séance apparaîtra ici, avec un point dans le mois.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Commencer une séance' })).toHaveAttribute('href', '/');
  });

  it('le mois en cours : un point par jour de séance, un anneau s’il y a eu un PR', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-22T12:00:00') });
    const from = encodeURIComponent(new Date(2026, 11, 1).toISOString());
    loggedIn({
      'GET /api/workouts?limit=20&offset=0': ok(PAGE),
      [`GET /api/workouts?from=${from}&limit=100`]: ok(PAGE),
    });
    renderAt('/historique');
    const grille = await screen.findByRole('img', { name: 'Décembre : 2 séances, dont 1 avec un PR. Dernière le 20.' });
    expect(grille.querySelector('[data-jour="20"]')).toHaveClass('s', 'pr');
    expect(grille.querySelector('[data-jour="18"]')).toHaveClass('s');
    expect(grille.querySelector('[data-jour="18"]')).not.toHaveClass('pr');
    expect(grille.querySelector('[data-jour="22"]')).toHaveClass('auj');
    vi.useRealTimers();
  });

  it('compte les séances, pas les jours : deux séances le même jour font 2', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-22T12:00:00') });
    const from = encodeURIComponent(new Date(2026, 11, 1).toISOString());
    const meme = { items: [summary(W2, '2026-12-20T17:00:00.000Z', '2026-12-20T18:05:00.000Z', 3, true), summary(W1, '2026-12-20T09:00:00.000Z', '2026-12-20T09:45:00.000Z', 1)], total: 2 };
    loggedIn({ 'GET /api/workouts?limit=20&offset=0': ok(meme), [`GET /api/workouts?from=${from}&limit=100`]: ok(meme) });
    renderAt('/historique');
    expect(await screen.findByRole('img', { name: 'Décembre : 2 séances, dont 1 avec un PR. Dernière le 20.' })).toBeInTheDocument();
    expect(screen.getByText('2 séances')).toBeInTheDocument();
    vi.useRealTimers();
  });

  it('sans réseau : le dit et propose de réessayer', async () => {
    loggedIn({ 'GET /api/workouts?limit=20&offset=0': 'network-error' });
    renderAt('/historique');
    expect(await screen.findByRole('alert')).toHaveTextContent('Pas de connexion réseau');
  });
});

describe('détail d’une séance', () => {
  it('affiche les exercices et les séries validées, échauffement signalé', async () => {
    loggedIn({ [`GET /api/workouts/${W2}`]: ok(DETAIL) });
    renderAt(`/historique/${W2}`);
    const block = within(await screen.findByRole('region', { name: 'Pec deck' }));
    expect(block.getAllByRole('listitem').map((li) => li.textContent)).toEqual(['30 kg × 12 (échauffement)', '60 kg × 10']);
    expect(block.getByRole('link', { name: 'Pec deck' })).toHaveAttribute('href', '/exercices/7');
    expect(screen.getByText('Durée : 1 h 05')).toBeInTheDocument();
    expect(screen.getByText('Bonne séance')).toBeInTheDocument();
  });

  it('suppression en deux gestes, puis retour à l’historique', async () => {
    const fetchMock = loggedIn({
      [`GET /api/workouts/${W2}`]: ok(DETAIL),
      [`DELETE /api/workouts/${W2}`]: ok({ deleted: true }),
      'GET /api/workouts?limit=20&offset=0': ok({ items: [PAGE.items[1]], total: 1 }),
    });
    renderAt(`/historique/${W2}`);
    await screen.findByRole('region', { name: 'Pec deck' }); // séance arrivée, gabarit parti
    fireEvent.click(screen.getByRole('button', { name: 'Supprimer la séance' }));
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'DELETE')).toBe(false);
    expect(screen.getByRole('alert')).toHaveTextContent('C’est définitif');
    fireEvent.click(screen.getByRole('button', { name: 'Oui, supprimer' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Historique' })).toBeInTheDocument();
    expect(fetchMock.mock.calls.filter(([, init]) => init?.method === 'DELETE')).toHaveLength(1);
  });

  it('annuler ne supprime rien', async () => {
    const fetchMock = loggedIn({ [`GET /api/workouts/${W2}`]: ok(DETAIL) });
    renderAt(`/historique/${W2}`);
    await screen.findByRole('region', { name: 'Pec deck' }); // séance arrivée, gabarit parti
    fireEvent.click(screen.getByRole('button', { name: 'Supprimer la séance' }));
    fireEvent.click(screen.getByRole('button', { name: 'Annuler' }));
    expect(screen.getByRole('button', { name: 'Supprimer la séance' })).toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'DELETE')).toBe(false);
  });

  it('suppression ratée hors ligne : la séance reste et l’erreur est dite', async () => {
    loggedIn({ [`GET /api/workouts/${W2}`]: ok(DETAIL), [`DELETE /api/workouts/${W2}`]: 'network-error' });
    renderAt(`/historique/${W2}`);
    await screen.findByRole('region', { name: 'Pec deck' }); // séance arrivée, gabarit parti
    fireEvent.click(screen.getByRole('button', { name: 'Supprimer la séance' }));
    fireEvent.click(screen.getByRole('button', { name: 'Oui, supprimer' }));
    expect(await screen.findByText(/Séance non supprimée/)).toHaveTextContent('Pas de connexion réseau');
    expect(screen.getByRole('region', { name: 'Pec deck' })).toBeInTheDocument();
  });

  it('séance d’un autre compte ou supprimée : introuvable', async () => {
    loggedIn({ [`GET /api/workouts/${W1}`]: { status: 404, body: { error: 'Séance introuvable' } } });
    renderAt(`/historique/${W1}`);
    expect(await screen.findByRole('heading', { level: 1, name: 'Séance introuvable' })).toBeInTheDocument();
  });
});
