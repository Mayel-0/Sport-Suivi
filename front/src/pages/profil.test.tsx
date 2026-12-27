import { onlineManager } from '@tanstack/react-query';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { rememberWeights, today } from '../account/poids';
import { loggedIn, ME, renderAt, type Reply } from '../test-utils';

const ok = (body: unknown, status = 200): Reply => ({ status, body });
const calls = (fetchMock: ReturnType<typeof loggedIn>, method: string, url: string) =>
  fetchMock.mock.calls.filter(([u, init]) => u === url && (init?.method ?? 'GET') === method);
const bodyOf = (call: [string, RequestInit?]) => JSON.parse(String(call[1]?.body));
const radio = (group: string, name: string) => within(screen.getByRole('radiogroup', { name: group })).getByRole('radio', { name });

/** « 81 kg » avec l'espace insécable (le texte de la page n'est pas normalisé de la même façon). */
const kgText = (n: string) => new RegExp(`^${n}\\s+kg$`);

const PESEES = [
  { id: 'p2', measuredOn: '2026-12-20', weightKg: 79.5 },
  { id: 'p1', measuredOn: '2026-12-01', weightKg: 81 },
];

// Deux appuis successifs sont deux vraies réponses : l'horloge avance d'une seconde à chaque lecture,
// au-delà du rebond de 500 ms qui protège l'écran qui arrive.
beforeEach(() => {
  localStorage.clear();
  let clock = Date.now();
  vi.spyOn(Date, 'now').mockImplementation(() => (clock += 1000));
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  onlineManager.setOnline(true);
});

/** Téléphone hors ligne (navigator.onLine à false) : l'écriture échoue tout de suite, rien n'est mis en pause. */
const horsLigne = () => act(() => onlineManager.setOnline(false));
/** Retour du réseau : une écriture mise en pause partirait maintenant. */
const retourDuReseau = async () => {
  await act(async () => {
    onlineManager.setOnline(true);
    await new Promise((r) => setTimeout(r, 50));
  });
};

describe('/bienvenue, juste après l’inscription', () => {
  const h1 = (name: string) => screen.findByRole('heading', { level: 1, name });
  const touche = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));

  it('tout passer mène à l’accueil sans rien envoyer', async () => {
    const fetchMock = loggedIn();
    const router = renderAt('/bienvenue');
    await h1('Ton objectif\u00a0?');
    expect(screen.getByRole('img', { name: 'Étape 1 sur 4' })).toBeInTheDocument();
    touche('Passer');
    await h1('Quelle intensité\u00a0?');
    touche('Passer');
    await h1('Ton niveau\u00a0?');
    touche('Passer');
    await h1('Taille et poids\u00a0?');
    touche('Terminer');
    await waitFor(() => expect(router.state.location.pathname).toBe('/'));
    expect(calls(fetchMock, 'PATCH', '/api/me')).toHaveLength(0);
  });

  it('une question par écran : répondre passe à la suivante, revenir garde la réponse, tout part à la fin', async () => {
    const fetchMock = loggedIn({
      'PATCH /api/me': ok({ ...ME, goal: 'muscle', intensity: 'hard', level: 'beginner', heightCm: 178 }),
      'POST /api/me/weights': ok({ id: 'p9', measuredOn: today(), weightKg: 80.5 }, 201),
    });
    const router = renderAt('/bienvenue');
    await h1('Ton objectif\u00a0?');
    touche('Gagner en force');
    await h1('Quelle intensité\u00a0?');
    touche('Revenir');
    await h1('Ton objectif\u00a0?');
    expect(screen.getByRole('button', { name: 'Gagner en force' })).toHaveAttribute('aria-pressed', 'true');
    touche('Prendre du muscle');
    await h1('Quelle intensité\u00a0?');
    touche('Soutenue 5 machines par séance');
    await h1('Ton niveau\u00a0?');
    touche(/^Débutant/);
    await h1('Taille et poids\u00a0?');
    fireEvent.change(screen.getByLabelText('Taille'), { target: { value: '178' } });
    fireEvent.change(screen.getByLabelText('Poids'), { target: { value: '80,5' } });
    touche('Terminer');

    await waitFor(() => expect(router.state.location.pathname).toBe('/'));
    expect(bodyOf(calls(fetchMock, 'PATCH', '/api/me')[0])).toEqual({ goal: 'muscle', intensity: 'hard', level: 'beginner', heightCm: 178 });
    expect(bodyOf(calls(fetchMock, 'POST', '/api/me/weights')[0])).toEqual({ weightKg: 80.5, measuredOn: today() });
  });

  it('retour du téléphone : la question d’avant, réponse gardée ; une fois fini, le retour depuis l’accueil ne rouvre pas les questions', async () => {
    loggedIn({ 'PATCH /api/me': ok({ ...ME, goal: 'strength' }) });
    const router = renderAt('/bienvenue');
    await h1('Ton objectif\u00a0?');
    touche('Gagner en force');
    await h1('Quelle intensité\u00a0?');
    await act(() => router.navigate(-1)); // bouton du téléphone ou glissement iPhone
    await h1('Ton objectif\u00a0?');
    expect(screen.getByRole('button', { name: 'Gagner en force' })).toHaveAttribute('aria-pressed', 'true');
    touche('Gagner en force');
    await h1('Quelle intensité\u00a0?');
    touche('Passer');
    await h1('Ton niveau\u00a0?');
    touche('Passer');
    await h1('Taille et poids\u00a0?');
    touche('Terminer');
    await waitFor(() => expect(router.state.location.pathname).toBe('/'));
    expect(router.state.historyAction).toBe('REPLACE');
    await act(() => router.navigate(-1));
    expect(router.state.location.pathname).not.toBe('/bienvenue');
  });

  /** Jusqu'à « Taille et poids » en passant les questions d'avant. */
  async function mesures() {
    await h1('Ton objectif\u00a0?');
    for (let i = 0; i < 3; i++) touche('Passer');
    await h1('Taille et poids\u00a0?');
  }

  it('refuse une taille ou un poids hors bornes avant l’envoi', async () => {
    const fetchMock = loggedIn();
    renderAt('/bienvenue');
    await mesures();
    fireEvent.change(screen.getByLabelText('Taille'), { target: { value: '1780' } });
    fireEvent.change(screen.getByLabelText('Poids'), { target: { value: '8' } });
    touche('Terminer');
    expect(await screen.findByText('Taille en cm, entre 100 et 250.')).toBeInTheDocument();
    expect(screen.getByText('Poids en kg, entre 20 et 300.')).toBeInTheDocument();
    expect(screen.getByLabelText('Taille')).toHaveAttribute('aria-invalid', 'true');
    expect(calls(fetchMock, 'PATCH', '/api/me')).toHaveLength(0);
  });

  it('hors ligne : le dit et garde la saisie', async () => {
    loggedIn({ 'PATCH /api/me': 'network-error' });
    const router = renderAt('/bienvenue');
    await mesures();
    fireEvent.change(screen.getByLabelText('Taille'), { target: { value: '170' } });
    touche('Terminer');
    expect(await screen.findByRole('alert')).toHaveTextContent('Pas de connexion réseau : rien n’est perdu');
    expect(router.state.location.pathname).toBe('/bienvenue');
    expect(screen.getByLabelText('Taille')).toHaveValue('170');
  });
});

describe('vrai hors ligne (navigator.onLine à false)', () => {
  it('/bienvenue : message, saisie gardée, rien renvoyé tout seul au retour du réseau', async () => {
    const fetchMock = loggedIn({ 'PATCH /api/me': 'network-error' });
    const router = renderAt('/bienvenue');
    await screen.findByRole('heading', { level: 1, name: 'Ton objectif\u00a0?' });
    for (let i = 0; i < 3; i++) fireEvent.click(screen.getByRole('button', { name: 'Passer' }));
    fireEvent.change(await screen.findByLabelText('Taille'), { target: { value: '170' } });
    horsLigne();
    fireEvent.click(screen.getByRole('button', { name: 'Terminer' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Pas de connexion réseau');
    expect(screen.getByRole('button', { name: 'Terminer' })).not.toHaveAttribute('aria-busy');
    expect(screen.getByLabelText('Taille')).toHaveValue('170');
    await retourDuReseau();
    expect(calls(fetchMock, 'PATCH', '/api/me')).toHaveLength(1);
    expect(router.state.location.pathname).toBe('/bienvenue');
  });

  it('Poids : message, saisie gardée, rien renvoyé tout seul au retour du réseau', async () => {
    const fetchMock = loggedIn({ 'GET /api/me/weights': ok({ items: PESEES }), 'POST /api/me/weights': 'network-error' });
    renderAt('/profil/poids');
    await screen.findByText(kgText('81'));
    const ajout = within(screen.getByRole('form', { name: 'Nouvelle pesée' }));
    fireEvent.change(ajout.getByLabelText('Poids'), { target: { value: '78' } });
    horsLigne();
    fireEvent.click(ajout.getByRole('button', { name: 'Ajouter' }));
    expect(await ajout.findByRole('alert')).toHaveTextContent('Pas de connexion réseau : pas enregistré');
    expect(ajout.getByRole('button', { name: 'Ajouter' })).not.toHaveAttribute('aria-busy');
    expect(ajout.getByLabelText('Poids')).toHaveValue('78');
    await retourDuReseau();
    expect(calls(fetchMock, 'POST', '/api/me/weights')).toHaveLength(1);
  });
});

describe('profil, section « Toi »', () => {
  it('une ligne par réponse, « À remplir » si vide, dernière pesée, et la phrase fixe du guide', async () => {
    loggedIn({ 'GET /api/me': ok({ ...ME, goal: 'strength', heightCm: 178 }), 'GET /api/me/weights': ok({ items: PESEES }) });
    renderAt('/profil');
    const toi = within(await screen.findByRole('region', { name: 'Toi' }));
    expect(toi.getByRole('link', { name: /^Objectif/ })).toHaveTextContent('Gagner en force');
    expect(toi.getByRole('link', { name: /^Intensité/ })).toHaveTextContent('À remplir');
    expect(toi.getByRole('link', { name: /^Niveau/ })).toHaveTextContent('À remplir');
    expect(toi.getByRole('link', { name: /^Taille/ })).toHaveTextContent(/178\s+cm/);
    expect(await toi.findByText(kgText('79,5'))).toBeInTheDocument();
    expect(toi.getByRole('link', { name: /^Poids/ })).toHaveAttribute('href', '/profil/poids');
    expect(toi.getByText(/s’adressent aux adultes en bonne santé/)).toBeInTheDocument();
  });

  it('« Toi » rouvre le même écran rempli ; Enregistrer revient au profil', async () => {
    const fetchMock = loggedIn({ 'GET /api/me': ok({ ...ME, goal: 'muscle', intensity: 'normal', level: 'advanced', heightCm: 178 }), 'PATCH /api/me': ok({ ...ME, level: null }) });
    const router = renderAt('/profil/toi');
    expect(await screen.findByRole('heading', { level: 1, name: 'Toi' })).toBeInTheDocument();
    expect(radio('Intensité', 'Normale')).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByLabelText('Taille')).toHaveValue('178');
    fireEvent.click(radio('Ton niveau', 'Avancé')); // retire la réponse
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/profil'));
    expect(bodyOf(calls(fetchMock, 'PATCH', '/api/me')[0])).toEqual({ goal: 'muscle', intensity: 'normal', level: null, heightCm: 178 });
    expect(calls(fetchMock, 'POST', '/api/me/weights')).toHaveLength(0);
  });
});

describe('/profil/poids', () => {
  it('liste et courbe, sans objectif ni IMC', async () => {
    loggedIn({ 'GET /api/me/weights': ok({ items: PESEES }) });
    renderAt('/profil/poids');
    const liste = await screen.findByRole('list');
    expect(within(liste).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['20 déc. 2026 79,5\u00a0kg', '1 déc. 2026 81\u00a0kg']);
    expect(screen.getByRole('img', { name: /Courbe du poids, 2 pesées : 81\u00a0kg le 1 déc. 2026, 79,5\u00a0kg le 20 déc. 2026/ })).toBeInTheDocument();
    expect(screen.queryByText(/IMC|objectif/i)).toBeNull();
  });

  it('courbe : les points suivent la date (1er, 10 et 24 décembre), pas le rang', async () => {
    const trois = [
      { id: 'c', measuredOn: '2026-12-24', weightKg: 80 },
      { id: 'b', measuredOn: '2026-12-10', weightKg: 81 },
      { id: 'a', measuredOn: '2026-12-01', weightKg: 82 },
    ];
    loggedIn({ 'GET /api/me/weights': ok({ items: trois }) });
    renderAt('/profil/poids');
    await screen.findByText(kgText('82'));
    expect(document.querySelector('.courbe polyline')!.getAttribute('points')).toBe('8,8 127,60 312,112');
  });

  it('ajoute, corrige et supprime une pesée', async () => {
    const fetchMock = loggedIn({
      'GET /api/me/weights': ok({ items: PESEES }),
      'POST /api/me/weights': ok({ id: 'p3', measuredOn: '2026-12-24', weightKg: 79 }, 201),
      'PATCH /api/me/weights/p1': ok({ id: 'p1', measuredOn: '2026-12-01', weightKg: 80.8 }),
      'DELETE /api/me/weights/p2': { status: 204 },
    });
    localStorage.setItem('sport-suivi:me', JSON.stringify(ME)); // téléphone déjà connecté : compte gardé
    renderAt('/profil/poids');
    await screen.findByText(kgText('81'));
    const ajout = within(screen.getByRole('form', { name: 'Nouvelle pesée' }));
    fireEvent.change(ajout.getByLabelText('Poids'), { target: { value: '79' } });
    fireEvent.change(ajout.getByLabelText('Date'), { target: { value: '2026-12-24' } });
    fireEvent.click(ajout.getByRole('button', { name: 'Ajouter' }));
    expect(await screen.findByText(kgText('79'))).toBeInTheDocument();
    expect(bodyOf(calls(fetchMock, 'POST', '/api/me/weights')[0])).toEqual({ weightKg: 79, measuredOn: '2026-12-24' });
    expect(JSON.parse(localStorage.getItem('sport-suivi:poids')!)).toHaveLength(3);

    fireEvent.click(screen.getByRole('button', { name: 'Corriger la pesée du 1 déc. 2026' }));
    const edition = within(screen.getByRole('form', { name: 'Corriger la pesée du 1 déc. 2026' }));
    fireEvent.change(edition.getByLabelText('Poids'), { target: { value: '80,8' } });
    fireEvent.click(edition.getByRole('button', { name: 'Enregistrer' }));
    expect(await screen.findByText(kgText('80,8'))).toBeInTheDocument();
    expect(bodyOf(calls(fetchMock, 'PATCH', '/api/me/weights/p1')[0])).toEqual({ weightKg: 80.8, measuredOn: '2026-12-01' });

    fireEvent.click(screen.getByRole('button', { name: 'Corriger la pesée du 20 déc. 2026' }));
    fireEvent.click(within(screen.getByRole('form', { name: 'Corriger la pesée du 20 déc. 2026' })).getByRole('button', { name: 'Supprimer' }));
    await waitFor(() => expect(screen.queryByText(kgText('79,5'))).toBeNull());
    expect(calls(fetchMock, 'DELETE', '/api/me/weights/p2')).toHaveLength(1);
  });

  it('hors ligne : la liste se lit encore ; un ajout qui échoue le dit et garde la saisie', async () => {
    localStorage.setItem('sport-suivi:poids', JSON.stringify(PESEES));
    loggedIn({ 'GET /api/me/weights': 'network-error', 'POST /api/me/weights': 'network-error' });
    renderAt('/profil/poids');
    expect(await screen.findByText(kgText('79,5'))).toBeInTheDocument();
    const ajout = within(screen.getByRole('form', { name: 'Nouvelle pesée' }));
    fireEvent.change(ajout.getByLabelText('Poids'), { target: { value: '78' } });
    fireEvent.click(ajout.getByRole('button', { name: 'Ajouter' }));
    expect(await ajout.findByRole('alert')).toHaveTextContent('Pas de connexion réseau : pas enregistré. Ta saisie reste là');
    expect(ajout.getByLabelText('Poids')).toHaveValue('78');
  });

  it('pesées reçues après la déconnexion : jamais réécrites sur le téléphone', () => {
    localStorage.removeItem('sport-suivi:me'); // compte déjà oublié (déconnexion ou 401)
    rememberWeights(PESEES);
    expect(localStorage.getItem('sport-suivi:poids')).toBeNull();
    localStorage.setItem('sport-suivi:me', JSON.stringify(ME));
    rememberWeights(PESEES);
    expect(localStorage.getItem('sport-suivi:poids')).not.toBeNull();
  });

  it('la déconnexion efface les pesées du téléphone', async () => {
    localStorage.setItem('sport-suivi:poids', JSON.stringify(PESEES));
    loggedIn({ 'GET /api/me/weights': ok({ items: PESEES }), 'POST /api/auth/logout': { status: 204 } });
    const router = renderAt('/profil');
    await screen.findByText(kgText('79,5'));
    fireEvent.click(screen.getByRole('button', { name: 'Se déconnecter' }));
    await waitFor(() => expect(router.state.location.pathname).not.toBe('/profil'));
    expect(localStorage.getItem('sport-suivi:poids')).toBeNull();
  });
});
