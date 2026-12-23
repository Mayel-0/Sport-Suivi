import { fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { loggedIn, ME, renderAt } from '../test-utils';
import { readState, transact } from '../workout/store';

const calls = (fetchMock: ReturnType<typeof loggedIn>, method: string, url: string) =>
  fetchMock.mock.calls.filter(([u, init]) => u === url && (init?.method ?? 'GET') === method);

afterEach(() => vi.unstubAllGlobals());

describe('repos entre deux séances d’un groupe', () => {
  it('affiche le réglage du compte et enregistre le nouveau', async () => {
    const fetchMock = loggedIn({ 'PATCH /api/me': { status: 200, body: { ...ME, restHours: 72 } } });
    renderAt('/profil');
    const select = await screen.findByLabelText('Repos avant de reproposer un groupe');
    expect(select).toHaveValue('48');
    fireEvent.change(select, { target: { value: '72' } });
    await waitFor(() => expect(select).toHaveValue('72'));
    const [[, init]] = calls(fetchMock, 'PATCH', '/api/me');
    expect(JSON.parse(String(init?.body))).toEqual({ restHours: 72 });
  });

  it('hors ligne : le dit et garde l’ancienne valeur', async () => {
    loggedIn({ 'PATCH /api/me': 'network-error' });
    renderAt('/profil');
    fireEvent.change(await screen.findByLabelText('Repos avant de reproposer un groupe'), { target: { value: '24' } });
    expect(await screen.findByRole('alert')).toHaveTextContent('Réglage non enregistré. Pas de connexion réseau');
    expect(screen.getByLabelText('Repos avant de reproposer un groupe')).toHaveValue('48');
  });
});

describe('export des données', () => {
  it('télécharge le JSON du serveur', async () => {
    const createObjectURL = vi.fn(() => 'blob:export');
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL, revokeObjectURL: vi.fn() }));
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    loggedIn({ 'GET /api/me/export': { status: 200, body: { format: 'sport-suivi-export', exportedAt: '2026-12-23T10:00:00.000Z', workouts: [] } } });
    renderAt('/profil');
    fireEvent.click(await screen.findByRole('button', { name: 'Exporter mes données' }));
    expect(await screen.findByText('Export téléchargé (fichier JSON).')).toBeInTheDocument();
    const link = click.mock.contexts[0] as HTMLAnchorElement;
    expect(link.download).toBe('sport-suivi-2026-12-23.json');
    const blob = (createObjectURL.mock.calls[0] as unknown as [Blob])[0];
    expect(JSON.parse(await blob.text())).toMatchObject({ format: 'sport-suivi-export' });
    click.mockRestore();
  });

  it('hors ligne : le dit', async () => {
    loggedIn({ 'GET /api/me/export': 'network-error' });
    renderAt('/profil');
    fireEvent.click(await screen.findByRole('button', { name: 'Exporter mes données' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Export impossible. Pas de connexion réseau');
  });
});

describe('suppression du compte', () => {
  const open = async () => {
    fireEvent.click(await screen.findByRole('button', { name: 'Supprimer mon compte et mes données' }));
    return screen.getByRole('dialog', { name: 'Supprimer ton compte\u00a0?' });
  };

  it('redemande le mot de passe, efface tout sur le téléphone et revient à la connexion', async () => {
    const fetchMock = loggedIn({ 'DELETE /api/me': { status: 200, body: { deleted: true } } });
    // Après la suppression, la session n'existe plus : /api/me répond 401.
    const server = fetchMock.getMockImplementation()!;
    fetchMock.mockImplementation(async (url, init) =>
      url === '/api/me' && !init?.method && calls(fetchMock, 'DELETE', '/api/me').length
        ? new Response(JSON.stringify({ error: 'Non connecté' }), { status: 401 })
        : server(url, init),
    );
    localStorage.setItem('sport-suivi:me', JSON.stringify(ME));
    await transact((s) => ({ ...s, owner: ME.id, active: { id: 'w1', startedAt: '2026-12-23T10:00:00.000Z', exercises: [] } }));
    renderAt('/profil');
    await open();
    const confirm = screen.getByRole('button', { name: 'Supprimer mon compte' });
    expect(confirm).toBeDisabled();
    expect(calls(fetchMock, 'DELETE', '/api/me')).toHaveLength(0);

    fireEvent.change(screen.getByLabelText('Ton mot de passe'), { target: { value: 'un-mot-de-passe-solide' } });
    fireEvent.click(confirm);
    expect(await screen.findByRole('heading', { level: 1, name: /connexion$/ })).toBeInTheDocument();
    const [[, init]] = calls(fetchMock, 'DELETE', '/api/me');
    expect(JSON.parse(String(init?.body))).toEqual({ password: 'un-mot-de-passe-solide' });
    expect(localStorage.getItem('sport-suivi:me')).toBeNull();
    expect(await readState()).toMatchObject({ owner: null, active: null, outbox: [] });
  });

  it('mauvais mot de passe : le dit, rien n’est effacé', async () => {
    loggedIn({ 'DELETE /api/me': { status: 403, body: { error: 'Mot de passe incorrect' } } });
    await transact((s) => ({ ...s, owner: ME.id, active: { id: 'w1', startedAt: '2026-12-23T10:00:00.000Z', exercises: [] } }));
    renderAt('/profil');
    await open();
    fireEvent.change(screen.getByLabelText('Ton mot de passe'), { target: { value: 'faux' } });
    fireEvent.click(screen.getByRole('button', { name: 'Supprimer mon compte' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Mot de passe incorrect.');
    expect((await readState()).active?.id).toBe('w1');
  });

  it('trop de tentatives : le dit', async () => {
    loggedIn({ 'DELETE /api/me': { status: 429, body: { error: 'Trop de tentatives' } } });
    renderAt('/profil');
    await open();
    fireEvent.change(screen.getByLabelText('Ton mot de passe'), { target: { value: 'faux' } });
    fireEvent.click(screen.getByRole('button', { name: 'Supprimer mon compte' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Trop de tentatives, réessaie dans 15 minutes.');
  });

  it('annuler referme sans rien envoyer', async () => {
    const fetchMock = loggedIn();
    renderAt('/profil');
    await open();
    fireEvent.click(screen.getByRole('button', { name: 'Garder mon compte' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(calls(fetchMock, 'DELETE', '/api/me')).toHaveLength(0);
  });
});

describe('crédits', () => {
  it('cite le modèle 3D sous CC BY-SA 4.0 et les tracés 2D sous MIT', async () => {
    loggedIn();
    renderAt('/profil');
    const credits = await screen.findByRole('region', { name: 'Modèle 3D' });
    expect(credits).toHaveTextContent('hoik-muscle-model');
    expect(credits).toHaveTextContent('Z-Anatomy (Gauthier Kervyn)');
    expect(credits).toHaveTextContent('licence MIT');
    expect(screen.getByRole('link', { name: 'CC BY-SA 4.0' })).toHaveAttribute('href', 'https://creativecommons.org/licenses/by-sa/4.0/deed.fr');
  });
});
