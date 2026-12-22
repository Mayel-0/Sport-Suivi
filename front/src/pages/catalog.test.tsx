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
    expect(document.documentElement.dataset.theme).toBe('system');

    fireEvent.click(screen.getByRole('radio', { name: 'Sombre' }));
    await vi.waitFor(() => expect(document.documentElement.dataset.theme).toBe('dark'));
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
