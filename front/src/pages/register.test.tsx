import { fireEvent, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { loggedOut, ME, renderAt } from '../test-utils';

const PASSWORD = 'un-mot-de-passe-solide';

function fillRegister(email: string, password: string) {
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: email } });
  fireEvent.change(screen.getByLabelText('Mot de passe'), { target: { value: password } });
  fireEvent.click(screen.getByRole('button', { name: 'Créer mon compte' }));
}

afterEach(() => vi.unstubAllGlobals());

describe('inscription', () => {
  it('la connexion mène à l’inscription, et l’inscription ramène à la connexion', async () => {
    loggedOut();
    const router = renderAt('/login');
    fireEvent.click(await screen.findByRole('link', { name: 'Créer un compte' }));
    expect(await screen.findByRole('heading', { level: 1, name: /inscription$/ })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/inscription');
    fireEvent.click(screen.getByRole('link', { name: 'J’ai déjà un compte' }));
    expect(await screen.findByRole('heading', { level: 1, name: /connexion$/ })).toBeInTheDocument();
    expect(screen.queryByText(/créés par Maël/)).not.toBeInTheDocument();
  });

  it('crée le compte, ouvre la session et mène à l’accueil', async () => {
    const fetchMock = loggedOut({ 'POST /api/auth/register': { status: 201, body: ME } });
    const router = renderAt('/inscription');
    expect(await screen.findByText(/supprimer ton compte et toutes tes données depuis le profil/)).toBeInTheDocument();
    fillRegister('mael@test.fr', PASSWORD);
    await vi.waitFor(() => expect(router.state.location.pathname).toBe('/'));
    const [, init] = fetchMock.mock.calls.find(([url]) => url === '/api/auth/register')!;
    expect(JSON.parse(String(init?.body))).toEqual({ email: 'mael@test.fr', password: PASSWORD, site: '' });
  });

  it('le champ piège est caché aux lecteurs d’écran et hors du clavier', async () => {
    loggedOut();
    renderAt('/inscription');
    await screen.findByLabelText('Email');
    expect(screen.queryByRole('textbox', { name: /Site web/ })).not.toBeInTheDocument(); // aria-hidden
    const piege = document.querySelector<HTMLInputElement>('input[name="site"]')!;
    expect(piege.tabIndex).toBe(-1);
    expect(screen.getByLabelText('Mot de passe')).toHaveAttribute('autocomplete', 'new-password');
  });

  it.each([
    [409, 'Un compte existe déjà avec cet email. Connecte-toi.'],
    [403, 'Les inscriptions sont complètes pour le moment.'],
    [429, 'Trop de comptes créés depuis cette connexion, réessaie dans une heure'],
  ])('affiche le refus du serveur (%i) sans quitter la page', async (status, error) => {
    loggedOut({ 'POST /api/auth/register': { status, body: { error } } });
    const router = renderAt('/inscription');
    await screen.findByLabelText('Email');
    fillRegister('mael@test.fr', PASSWORD);
    expect(await screen.findByRole('alert')).toHaveTextContent(error);
    expect(router.state.location.pathname).toBe('/inscription');
    expect(screen.getByLabelText('Email')).toHaveAttribute('aria-invalid', 'true');
  });

  it('coupure réseau : le dit', async () => {
    loggedOut({ 'POST /api/auth/register': 'network-error' });
    renderAt('/inscription');
    await screen.findByLabelText('Email');
    fillRegister('mael@test.fr', PASSWORD);
    expect(await screen.findByRole('alert')).toHaveTextContent('Pas de connexion réseau');
  });
});
