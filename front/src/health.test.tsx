import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { HealthStatus } from './HealthStatus';
import { mockApi } from './test-utils';

function rendre() {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <HealthStatus />
    </QueryClientProvider>,
  );
}
afterEach(() => vi.restoreAllMocks());

describe('Profil : état du serveur', () => {
  it('hors connexion : « Serveur : hors connexion », sans alerte ni requête', async () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    const fetchMock = mockApi({});
    rendre();
    expect(screen.getByRole('status')).toHaveTextContent('Serveur : hors connexion');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('en ligne et serveur qui répond : « Serveur : disponible »', async () => {
    mockApi({ 'GET /api/health': { status: 200, body: { status: 'ok', db: 'ok' } } });
    rendre();
    expect(await screen.findByText('Serveur : disponible')).toBeInTheDocument();
  });

  it('réseau là mais serveur muet ou base en panne : l’alerte', async () => {
    mockApi({ 'GET /api/health': 'network-error' });
    rendre();
    expect(await screen.findByRole('alert')).toHaveTextContent('Serveur injoignable pour le moment');
  });
});
