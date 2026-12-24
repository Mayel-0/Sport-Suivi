import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { vi } from 'vitest';
import { routes } from './routes';

/** Fausse API et rendu de l'app à une adresse donnée, partagés par les tests. */
export const ME = { id: 'u1', email: 'mael@test.fr', theme: 'system', restHours: 48 };
export type Reply = { status: number; body?: unknown } | 'network-error';

export function mockApi(replies: Record<string, Reply>) {
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    const reply = replies[`${init?.method ?? 'GET'} ${url}`] ?? { status: 404, body: { error: 'Ressource introuvable' } };
    if (reply === 'network-error') throw new TypeError('Failed to fetch');
    return new Response(reply.body === undefined ? null : JSON.stringify(reply.body), { status: reply.status });
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

export const loggedIn = (extra: Record<string, Reply> = {}) =>
  mockApi({ 'GET /api/me': { status: 200, body: ME }, 'GET /api/health': { status: 200, body: { status: 'ok', db: 'ok' } }, ...extra });
export const loggedOut = (extra: Record<string, Reply> = {}) =>
  mockApi({ 'GET /api/me': { status: 401, body: { error: 'Non connecté' } }, ...extra });

export function renderAt(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  // Mêmes réglages de mutation que main.tsx.
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { networkMode: 'always' } } });
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return router;
}

