import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { routes } from './routes';

function renderAt(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
}

function mockFetch(status: number, body: unknown) {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status })));
}

afterEach(() => vi.unstubAllGlobals());

describe('accueil', () => {
  it("affiche la réponse de /api/health", async () => {
    mockFetch(200, { status: 'ok', db: 'ok' });
    renderAt('/');
    expect(await screen.findByText('API : ok · base : ok')).toBeInTheDocument();
    expect(fetch).toHaveBeenCalledWith('/api/health', expect.anything());
  });

  it("signale une API injoignable", async () => {
    mockFetch(503, { status: 'degraded', db: 'down' });
    renderAt('/');
    expect(await screen.findByRole('alert')).toHaveTextContent('API injoignable');
  });
});

describe('routes', () => {
  it.each([
    ['/login', 'Connexion'],
    ['/seance/1', 'Séance en cours'],
    ['/exercices', 'Exercices'],
    ['/exercices/1', 'Fiche machine'],
    ['/historique', 'Historique'],
    ['/alimentation', 'Alimentation'],
    ['/profil', 'Profil'],
    ['/nimporte-quoi', 'Page introuvable'],
  ])('%s affiche « %s »', (path, title) => {
    mockFetch(200, {});
    renderAt(path);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(title);
  });

  it("la connexion n'affiche pas la barre de navigation", () => {
    renderAt('/login');
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
  });
});
