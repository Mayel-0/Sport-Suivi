import { fireEvent, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DELAI_REQUETE_MS } from './api';
import { loggedIn, loggedOut, ME, mockApi, renderAt } from './test-utils';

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
    expect(await screen.findByRole('heading', { level: 1, name: /connexion$/ })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/login');
  });

  it('affiche la page demandée avec une session (rechargement)', async () => {
    loggedIn();
    renderAt('/');
    expect(await screen.findByRole('link', { name: 'Accueil' })).toHaveAttribute('aria-current', 'page');
  });

  it('signale une coupure réseau sans renvoyer vers la connexion', async () => {
    mockApi({ 'GET /api/me': 'network-error' });
    const router = renderAt('/');
    // Un nouvel essai automatique (1 s) avant d'afficher l'erreur.
    expect(await screen.findByRole('alert', {}, { timeout: 3000 })).toHaveTextContent('Pas de connexion réseau');
    expect(router.state.location.pathname).toBe('/');
    // Aux couleurs de l'app : le nom dans la bande rouge, « Réessayer » en bouton d'action sous le pouce.
    expect(screen.getByRole('heading', { level: 1, name: 'Sport-Suivi' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Réessayer' })).toHaveClass('btn', 'btn--action');
  });
});

describe('serveur muet', () => {
  it('la lecture du compte est coupée au bout de 10 s : page « Réessayer », pas « Chargement… » sans fin', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    vi.stubGlobal(
      'fetch',
      vi.fn((_url: string, init?: RequestInit) => new Promise((_ok, ko) => init?.signal?.addEventListener('abort', () => ko(new DOMException('coupée', 'AbortError'))))),
    );
    renderAt('/');
    expect(screen.getByRole('status')).toHaveTextContent('Chargement de ton compte');
    await vi.waitFor(() => expect(fetch).toHaveBeenCalled()); // la requête part après le premier rendu
    await vi.advanceTimersByTimeAsync(DELAI_REQUETE_MS);
    vi.useRealTimers();
    expect(await screen.findByRole('alert')).toHaveTextContent('Le serveur ne répond pas');
    expect(screen.getByRole('button', { name: 'Réessayer' })).toBeEnabled();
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
    expect(alert).toHaveTextContent('Vérifie et réessaie.');
    const password = screen.getByLabelText('Mot de passe');
    expect(password).toHaveAttribute('aria-describedby', alert.closest('[id]')!.id);
    expect(password).toHaveValue(''); // effacé, prêt à être retapé
  });

  it('« Voir » affiche le mot de passe, « Cacher » le masque', async () => {
    loggedOut();
    renderAt('/login');
    const password = await screen.findByLabelText('Mot de passe');
    expect(password).toHaveAttribute('type', 'password');
    fireEvent.click(screen.getByRole('button', { name: /^Voir\s?le mot de passe$/ }));
    expect(password).toHaveAttribute('type', 'text');
    fireEvent.click(screen.getByRole('button', { name: /^Cacher\s?le mot de passe$/ }));
    expect(password).toHaveAttribute('type', 'password');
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
    // Comme le vrai serveur : après la déconnexion, /api/me répond 401 (sinon la page de
    // connexion, si elle relit le compte, renvoie à l'accueil : test instable, une fois sur six).
    let session = true;
    mockApi({
      'GET /api/health': { status: 200, body: { status: 'ok', db: 'ok' } },
      get 'GET /api/me'() {
        return session ? { status: 200, body: ME } : { status: 401, body: { error: 'Non connecté' } };
      },
      get 'POST /api/auth/logout'() {
        session = false;
        return { status: 204 };
      },
    });
    const router = renderAt('/profil');
    expect(await screen.findByText('mael@test.fr')).toBeInTheDocument();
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
    ['/seance/1', 'Séance introuvable'],
    ['/exercices', 'Exercices'],
    ['/exercices/1', 'Exercice introuvable'],
    ['/historique', 'Historique'],
    ['/alimentation', 'Alimentation'],
    ['/profil', 'Profil'],
    ['/nimporte-quoi', 'Page introuvable'],
  ])('%s affiche « %s »', async (path, title) => {
    loggedIn();
    renderAt(path);
    expect(await screen.findByRole('heading', { level: 1, name: title })).toBeInTheDocument();
  });
});
