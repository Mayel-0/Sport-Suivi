import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { routes } from './routes';

const ME = { id: 'u1', email: 'mael@test.fr' };
type Reply = { status: number; body?: unknown } | 'network-error';

/** Fausse API : une réponse par « MÉTHODE /chemin ». */
function mockApi(replies: Record<string, Reply>) {
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    const reply = replies[`${init?.method ?? 'GET'} ${url}`] ?? { status: 404, body: { error: 'Ressource introuvable' } };
    if (reply === 'network-error') throw new TypeError('Failed to fetch');
    return new Response(reply.body === undefined ? null : JSON.stringify(reply.body), { status: reply.status });
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

const loggedIn = (extra: Record<string, Reply> = {}) =>
  mockApi({ 'GET /api/me': { status: 200, body: ME }, 'GET /api/health': { status: 200, body: { status: 'ok', db: 'ok' } }, ...extra });
const loggedOut = (extra: Record<string, Reply> = {}) =>
  mockApi({ 'GET /api/me': { status: 401, body: { error: 'Non connecté' } }, ...extra });

function renderAt(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return router;
}

function fillLogin(email: string, password: string) {
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: email } });
  fireEvent.change(screen.getByLabelText('Mot de passe'), { target: { value: password } });
  fireEvent.click(screen.getByRole('button', { name: 'Se connecter' }));
}

afterEach(() => vi.unstubAllGlobals());

describe('accès', () => {
  it.each(['/', '/exercices', '/profil'])('%s redirige vers /login sans session', async (path) => {
    loggedOut();
    const router = renderAt(path);
    expect(await screen.findByRole('heading', { level: 1, name: 'Connexion' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/login');
  });

  it('affiche la page demandée avec une session (rechargement)', async () => {
    loggedIn();
    renderAt('/');
    expect(await screen.findByText('API : ok · base : ok')).toBeInTheDocument();
  });

  it('signale une coupure réseau sans renvoyer vers la connexion', async () => {
    mockApi({ 'GET /api/me': 'network-error' });
    const router = renderAt('/');
    // Un nouvel essai automatique (1 s) avant d'afficher l'erreur.
    expect(await screen.findByRole('alert', {}, { timeout: 3000 })).toHaveTextContent('Pas de connexion réseau');
    expect(router.state.location.pathname).toBe('/');
    expect(screen.getByRole('button', { name: 'Réessayer' })).toBeInTheDocument();
  });
});

describe('connexion', () => {
  it('connecte puis ramène à la page demandée', async () => {
    const fetchMock = loggedOut({ 'POST /api/auth/login': { status: 200, body: ME } });
    const router = renderAt('/historique');
    await screen.findByLabelText('Email');
    fillLogin('mael@test.fr', 'secret');

    expect(await screen.findByRole('heading', { level: 1, name: 'Historique' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/historique');
    const [, init] = fetchMock.mock.calls.find(([url]) => url === '/api/auth/login')!;
    expect(JSON.parse(String(init?.body))).toEqual({ email: 'mael@test.fr', password: 'secret' });
  });

  it('affiche le refus du serveur et relie le message aux champs', async () => {
    loggedOut({ 'POST /api/auth/login': { status: 401, body: { error: 'Email ou mot de passe incorrect' } } });
    renderAt('/login');
    await screen.findByLabelText('Email');
    fillLogin('mael@test.fr', 'faux');

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Email ou mot de passe incorrect');
    expect(screen.getByLabelText('Mot de passe')).toHaveAttribute('aria-describedby', alert.id);
  });

  it('signale une coupure réseau à la connexion', async () => {
    loggedOut({ 'POST /api/auth/login': 'network-error' });
    renderAt('/login');
    await screen.findByLabelText('Email');
    fillLogin('mael@test.fr', 'secret');
    expect(await screen.findByRole('alert')).toHaveTextContent('Pas de connexion réseau');
  });

  it("n'affiche pas la barre de navigation", async () => {
    loggedOut();
    renderAt('/login');
    await screen.findByLabelText('Email');
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
  });

  it('les champs ont les bons autocomplete pour les gestionnaires de mots de passe', async () => {
    loggedOut();
    renderAt('/login');
    expect(await screen.findByLabelText('Email')).toHaveAttribute('autocomplete', 'username');
    expect(screen.getByLabelText('Mot de passe')).toHaveAttribute('autocomplete', 'current-password');
  });
});

describe('profil', () => {
  it('déconnecte et renvoie vers /login', async () => {
    loggedIn({ 'POST /api/auth/logout': { status: 204 } });
    const router = renderAt('/profil');
    expect(await screen.findByText('Connecté avec mael@test.fr')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Se déconnecter' }));
    expect(await screen.findByLabelText('Email')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/login');
  });

  it('reste connecté et prévient si le réseau coupe à la déconnexion', async () => {
    loggedIn({ 'POST /api/auth/logout': 'network-error' });
    const router = renderAt('/profil');
    fireEvent.click(await screen.findByRole('button', { name: 'Se déconnecter' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Pas de connexion réseau');
    expect(router.state.location.pathname).toBe('/profil');
  });
});

describe('routes', () => {
  it.each([
    ['/seance/1', 'Séance en cours'],
    ['/exercices', 'Exercices'],
    ['/exercices/1', 'Fiche machine'],
    ['/historique', 'Historique'],
    ['/alimentation', 'Alimentation'],
    ['/profil', 'Profil'],
    ['/nimporte-quoi', 'Page introuvable'],
  ])('%s affiche « %s »', async (path, title) => {
    loggedIn();
    renderAt(path);
    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent(title);
  });
});
