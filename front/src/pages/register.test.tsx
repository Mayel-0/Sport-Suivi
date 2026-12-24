import { fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { loggedOut, ME, renderAt, type Reply } from '../test-utils';

const PASSWORD = 'un-mot-de-passe-solide';
const submit = () => screen.getByRole('button', { name: /Créer mon compte|Création du compte/ });

function fillRegister(email: string, password: string) {
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: email } });
  fireEvent.change(screen.getByLabelText('Mot de passe'), { target: { value: password } });
  fireEvent.click(submit());
}

async function openRegister(reply?: Reply) {
  const fetchMock = loggedOut(reply ? { 'POST /api/auth/register': reply } : {});
  const router = renderAt('/inscription');
  await screen.findByRole('heading', { level: 1, name: 'Créer un compte' });
  return { fetchMock, router };
}

const registerCalls = (fetchMock: ReturnType<typeof loggedOut>) => fetchMock.mock.calls.filter(([url]) => url === '/api/auth/register');

afterEach(() => vi.unstubAllGlobals());

describe('inscription', () => {
  it('la connexion mène à l’inscription, et l’inscription ramène à la connexion', async () => {
    loggedOut();
    const router = renderAt('/login');
    fireEvent.click(await screen.findByRole('link', { name: 'Créer un compte' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Créer un compte' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/inscription');
    fireEvent.click(screen.getByRole('link', { name: 'Se connecter' }));
    expect(await screen.findByRole('heading', { level: 1, name: /connexion$/ })).toBeInTheDocument();
  });

  it('affiche le texte exact sur ce qui est enregistré', async () => {
    await openRegister();
    // Texte de Léa, espace insécable avant les deux-points (getByText la normalise : on lit le texte brut).
    expect(screen.getByText(/^Enregistré/).textContent).toBe('Enregistré\u00a0: ton email, tes séances, tes réglages et, si tu les donnes, ton objectif, ton niveau, ta taille et tes pesées. Tu peux tout exporter ou supprimer depuis ton profil.');
  });

  it('la règle du mot de passe se lit avant l’envoi : règle, compteur, coche', async () => {
    await openRegister();
    const regle = () => document.getElementById(screen.getByLabelText('Mot de passe').getAttribute('aria-describedby')!)!;
    expect(regle()).toHaveTextContent('12 caractères au moins');
    fireEvent.change(screen.getByLabelText('Mot de passe'), { target: { value: 'barre-ol' } });
    expect(regle()).toHaveTextContent('8/12 caractères, encore 4');
    fireEvent.change(screen.getByLabelText('Mot de passe'), { target: { value: 'barre-olympique' } });
    expect(regle()).toHaveTextContent('12 caractères au moins');
    expect(regle()).toHaveClass('regle--ok');
  });

  it('mot de passe trop court : rien n’est envoyé, pas d’erreur', async () => {
    const { fetchMock } = await openRegister({ status: 201, body: ME });
    fillRegister('mael@test.fr', 'barre-ol');
    expect(registerCalls(fetchMock)).toHaveLength(0);
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByLabelText('Mot de passe')).toHaveFocus();
  });

  it('crée le compte, ouvre la session et mène aux questions de /bienvenue', async () => {
    const { fetchMock, router } = await openRegister({ status: 201, body: ME });
    fillRegister('mael@test.fr', PASSWORD);
    await waitFor(() => expect(router.state.location.pathname).toBe('/bienvenue'));
    const [, init] = registerCalls(fetchMock)[0];
    expect(JSON.parse(String(init?.body))).toEqual({ email: 'mael@test.fr', password: PASSWORD, site: '' });
  });

  it('pendant l’envoi : « Création du compte », champs figés, un seul envoi', async () => {
    let answer: (r: Response) => void = () => {};
    const fetchMock = loggedOut();
    const base = fetchMock.getMockImplementation()!;
    fetchMock.mockImplementation((url: string, init?: RequestInit) =>
      url === '/api/auth/register' ? new Promise<Response>((r) => (answer = r)) : base(url, init),
    );
    renderAt('/inscription');
    await screen.findByLabelText('Email');
    fillRegister('mael@test.fr', PASSWORD);
    expect(await screen.findByRole('button', { name: 'Création du compte' })).toHaveAttribute('aria-busy', 'true');
    expect(screen.getByLabelText('Email')).toHaveAttribute('readonly');
    fireEvent.click(submit());
    expect(registerCalls(fetchMock)).toHaveLength(1);
    answer(new Response(JSON.stringify(ME), { status: 201 }));
  });

  it('le champ piège est caché aux lecteurs d’écran et hors du clavier', async () => {
    await openRegister();
    expect(screen.queryByRole('textbox', { name: /Site web/ })).not.toBeInTheDocument(); // aria-hidden
    expect(document.querySelector<HTMLInputElement>('input[name="site"]')!.tabIndex).toBe(-1);
    expect(screen.getByLabelText('Mot de passe')).toHaveAttribute('autocomplete', 'new-password');
  });

  it('email déjà pris : le dit sur le champ, avec un lien vers la connexion', async () => {
    await openRegister({ status: 409, body: { error: 'Un compte existe déjà avec cet email. Connecte-toi.' } });
    fillRegister('mael@test.fr', PASSWORD);
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Cet email a déjà un compte. Se connecter avec cet email.');
    expect(screen.getByLabelText('Email')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText('Email')).toHaveAttribute('aria-describedby', alert.id);
  });

  it('trop d’essais : délai du serveur, bouton bloqué jusqu’à la prochaine saisie', async () => {
    const { fetchMock } = await openRegister({ status: 429, body: { error: 'Trop de comptes créés depuis cette connexion, réessaie dans une heure' } });
    fillRegister('mael@test.fr', PASSWORD);
    expect(await screen.findByRole('alert')).toHaveTextContent('Trop d’essais. Réessaie dans une heure.');
    expect(submit()).toHaveAttribute('aria-disabled', 'true');
    fireEvent.click(submit());
    expect(registerCalls(fetchMock)).toHaveLength(1);
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'autre@test.fr' } });
    await waitFor(() => expect(submit()).not.toHaveAttribute('aria-disabled'));
  });

  it('inscriptions complètes : le dit, champs figés', async () => {
    await openRegister({ status: 403, body: { error: 'Les inscriptions sont complètes pour le moment.' } });
    fillRegister('mael@test.fr', PASSWORD);
    expect(await screen.findByRole('alert')).toHaveTextContent('Les inscriptions sont complètes. Les comptes existants marchent toujours.');
    expect(submit()).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByLabelText('Email')).toHaveAttribute('readonly');
  });

  it('téléphone hors ligne : bandeau hors connexion, bouton bloqué, rien n’est envoyé', async () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    const { fetchMock } = await openRegister();
    fillRegister('mael@test.fr', PASSWORD);
    expect(screen.getByText('Hors connexion. L’inscription demande le réseau.')).toBeInTheDocument();
    expect(submit()).toHaveAttribute('aria-disabled', 'true');
    expect(registerCalls(fetchMock)).toHaveLength(0);
    vi.restoreAllMocks();
  });

  it('coupure passagère en ligne : message, bouton actif, le renvoi passe sans rien retaper', async () => {
    const { fetchMock, router } = await openRegister('network-error');
    fillRegister('mael@test.fr', PASSWORD);
    expect(await screen.findByRole('alert')).toHaveTextContent('Serveur injoignable. Vérifie ta connexion puis réessaie.');
    expect(screen.queryByText(/Hors connexion/)).toBeNull();
    expect(submit()).not.toHaveAttribute('aria-disabled');
    // Le réseau revient : même formulaire, un seul appui.
    fetchMock.mockImplementation(async (url: string, init?: RequestInit) =>
      url === '/api/auth/register' && init?.method === 'POST'
        ? new Response(JSON.stringify(ME), { status: 201 })
        : new Response(JSON.stringify({ error: 'Non connecté' }), { status: 401 }),
    );
    fireEvent.click(submit());
    await waitFor(() => expect(router.state.location.pathname).toBe('/bienvenue'));
  });
});
