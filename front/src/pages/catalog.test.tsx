import { fireEvent, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Exercise } from '../api';
import { loggedIn, ME, renderAt } from '../test-utils';

const GROUPS = [
  { slug: 'chest', name: 'Pectoraux' },
  { slug: 'quads', name: 'Quadriceps' },
];
const PRESSE: Exercise = {
  id: 7,
  name: 'Presse à cuisses',
  originalName: 'Leg Press',
  equipment: 'machine',
  equipmentName: 'Machine',
  kind: 'weighted',
  isCustom: false,
  primaryMuscles: [{ slug: 'quads', name: 'Quadriceps' }],
  secondaryMuscles: [{ slug: 'glutes', name: 'Fessiers' }],
};
const PEC_DECK: Exercise = { ...PRESSE, id: 8, name: 'Pec deck (butterfly)', originalName: 'Butterfly', primaryMuscles: [{ slug: 'chest', name: 'Pectoraux' }], secondaryMuscles: [] };

const page = (items: Exercise[], total = items.length) => ({ status: 200, body: { items, total } });

afterEach(() => vi.unstubAllGlobals());

describe('catalogue', () => {
  it('cherche « presse » et affiche la machine en français avec son lien', async () => {
    loggedIn({
      'GET /api/muscle-groups': { status: 200, body: GROUPS },
      'GET /api/exercises?limit=30&offset=0': page([PRESSE, PEC_DECK]),
      'GET /api/exercises?limit=30&offset=0&q=presse': page([PRESSE]),
    });
    const router = renderAt('/exercices');
    expect(await screen.findByText('2 exercices')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Rechercher une machine ou un exercice'), { target: { value: 'presse' } });
    expect(await screen.findByText('1 exercice', {}, { timeout: 2000 })).toBeInTheDocument();
    expect(router.state.location.search).toBe('?q=presse');
    const link = screen.getByRole('link', { name: /Presse à cuisses/ });
    expect(link).toHaveAttribute('href', '/exercices/7');
    expect(link.closest('li')).toHaveAttribute('data-muscles', 'quads');
  });

  it('filtre par groupe musculaire', async () => {
    loggedIn({
      'GET /api/muscle-groups': { status: 200, body: GROUPS },
      'GET /api/exercises?limit=30&offset=0': page([PRESSE, PEC_DECK]),
      'GET /api/exercises?limit=30&offset=0&muscle=chest': page([PEC_DECK]),
    });
    renderAt('/exercices');
    const select = await screen.findByLabelText('Groupe musculaire');
    await screen.findByRole('option', { name: 'Pectoraux' });
    fireEvent.change(select, { target: { value: 'chest' } });
    expect(await screen.findByText('1 exercice')).toBeInTheDocument();
    expect(screen.getByText('Pec deck (butterfly)')).toBeInTheDocument();
    expect(screen.queryByText('Presse à cuisses')).not.toBeInTheDocument();
  });

  it('affiche plus de résultats à la demande', async () => {
    loggedIn({
      'GET /api/muscle-groups': { status: 200, body: GROUPS },
      'GET /api/exercises?limit=30&offset=0': page([PRESSE], 2),
      'GET /api/exercises?limit=30&offset=1': page([PEC_DECK], 2),
    });
    renderAt('/exercices');
    fireEvent.click(await screen.findByRole('button', { name: 'Afficher plus' }));
    expect(await screen.findByText('Pec deck (butterfly)')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Afficher plus' })).not.toBeInTheDocument();
  });

  it('dit quand rien ne correspond', async () => {
    loggedIn({ 'GET /api/muscle-groups': { status: 200, body: GROUPS }, 'GET /api/exercises?limit=30&offset=0': page([]) });
    renderAt('/exercices');
    expect(await screen.findByText('Aucun exercice ne correspond.')).toBeInTheDocument();
  });

  it('signale une coupure réseau avec un bouton pour réessayer', async () => {
    loggedIn({ 'GET /api/exercises?limit=30&offset=0': 'network-error' });
    renderAt('/exercices');
    expect(await screen.findByRole('alert')).toHaveTextContent('Pas de connexion réseau');
    expect(screen.getByRole('button', { name: 'Réessayer' })).toBeInTheDocument();
  });
});

describe('fiche machine', () => {
  it('affiche le nom, le matériel et les codes des muscles principaux et secondaires', async () => {
    loggedIn({ 'GET /api/exercises/7': { status: 200, body: PRESSE } });
    renderAt('/exercices/7');
    expect(await screen.findByRole('heading', { level: 1, name: 'Presse à cuisses' })).toBeInTheDocument();
    expect(screen.getByText('Leg Press')).toHaveAttribute('lang', 'en');
    expect(screen.getByText('Machine')).toBeInTheDocument();
    const primary = screen.getByRole('region', { name: 'Muscles principaux' });
    expect(within(primary).getByText('Quadriceps')).toHaveAttribute('data-muscle', 'quads');
    const secondary = screen.getByRole('region', { name: 'Muscles secondaires' });
    expect(within(secondary).getByText('Fessiers')).toHaveAttribute('data-role', 'secondary');
  });

  it('affiche la dernière fois, le PR et l’historique, chaque séance menant à son détail', async () => {
    const day = (date: string, sets: { weightKg: number; reps: number }[]) => ({ workoutId: `w-${date}`, date: `${date}T18:00:00.000Z`, sets, best: sets[0] });
    const history = [day('2026-12-20', [{ weightKg: 120, reps: 8 }, { weightKg: 120, reps: 6 }]), day('2026-12-15', [{ weightKg: 110, reps: 10 }])];
    loggedIn({
      'GET /api/exercises/7': { status: 200, body: PRESSE },
      'GET /api/exercises/7/stats': {
        status: 200,
        body: { last: history[0], pr: { weightKg: 120, reps: 8, workoutId: 'w-2026-12-20', date: history[0].date }, e1rm: { weightKg: 120, reps: 8, valueKg: 152, workoutId: 'w-2026-12-20', date: history[0].date }, history },
      },
    });
    renderAt('/exercices/7');
    const records = await screen.findByRole('region', { name: 'Dernière fois et PR' });
    expect(await within(records).findByText('120 kg × 8 · 120 kg × 6')).toBeInTheDocument();
    expect(within(records).getByText('152 kg')).toBeInTheDocument();
    const past = screen.getByRole('region', { name: 'Historique' });
    expect(within(past).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['20 déc. : 120 kg × 8 · 120 kg × 6', '15 déc. : 110 kg × 10']);
    expect(within(past).getByRole('link', { name: '15 déc.' })).toHaveAttribute('href', '/historique/w-2026-12-15');
  });

  it('jamais fait : le dit, sans historique', async () => {
    loggedIn({
      'GET /api/exercises/7': { status: 200, body: PRESSE },
      'GET /api/exercises/7/stats': { status: 200, body: { last: null, pr: null, e1rm: null, history: [] } },
    });
    renderAt('/exercices/7');
    expect(await screen.findByText('Première fois sur cet exercice.')).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Historique' })).toBeNull();
  });

  it('exercice d’un autre compte ou inexistant : introuvable', async () => {
    loggedIn({ 'GET /api/exercises/99': { status: 404, body: { error: 'Exercice introuvable' } } });
    renderAt('/exercices/99');
    expect(await screen.findByRole('heading', { level: 1, name: 'Exercice introuvable' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Retour au catalogue' })).toHaveAttribute('href', '/exercices');
  });
});

describe('thème', () => {
  it('enregistre le thème choisi dans le compte et l’applique à la page', async () => {
    const fetchMock = loggedIn({ 'PATCH /api/me': { status: 200, body: { ...ME, theme: 'dark' } } });
    renderAt('/profil');
    const system = await screen.findByRole('radio', { name: 'Comme le téléphone' });
    expect(system).toBeChecked();
    expect(document.documentElement.dataset.choix).toBe('systeme');

    fireEvent.click(screen.getByRole('radio', { name: 'Sombre' }));
    await vi.waitFor(() => expect(document.documentElement.dataset.theme).toBe('sombre'));
    expect(screen.getByRole('radio', { name: 'Sombre' })).toBeChecked();
    const [, init] = fetchMock.mock.calls.find(([url, i]) => url === '/api/me' && i?.method === 'PATCH')!;
    expect(JSON.parse(String(init?.body))).toEqual({ theme: 'dark' });
  });

  it('prévient si le thème n’a pas pu être enregistré', async () => {
    loggedIn({ 'PATCH /api/me': 'network-error' });
    renderAt('/profil');
    fireEvent.click(await screen.findByRole('radio', { name: 'Clair' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('thème non enregistré');
    expect(screen.getByRole('radio', { name: 'Comme le téléphone' })).toBeChecked();
  });
});
