import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Suggestion } from '../api';
import { loggedIn, ME, renderAt, type Reply } from '../test-utils';
import { finishWorkout } from '../workout/actions';
import { readState } from '../workout/store';

const SPLITS: Suggestion['splits'] = [
  { slug: 'push', name: 'Pecs / triceps', lastWorkedAt: '2026-12-22T10:00:00.000Z' },
  { slug: 'pull', name: 'Dos / biceps', lastWorkedAt: null },
  { slug: 'legs', name: 'Jambes', lastWorkedAt: null },
  { slug: 'shoulders_abs', name: 'Épaules / abdos', lastWorkedAt: null },
];
const PULL: Suggestion = {
  status: 'suggested',
  split: { slug: 'pull', name: 'Dos / biceps', muscles: ['lats', 'biceps'] },
  reason: 'Pas encore travaillé',
  allRecent: false,
  restHours: 48,
  exercises: [
    { id: 3, name: 'Tirage horizontal', kind: 'weighted', alreadyDone: true, last: { weightKg: 45, reps: 12 }, why: 'Faite 3 fois · Dos en épaisseur' },
    { id: 4, name: 'Curl haltères', kind: 'weighted', alreadyDone: false, last: null },
  ],
  splits: SPLITS,
};
const LEGS: Suggestion = { ...PULL, split: { slug: 'legs', name: 'Jambes', muscles: ['quads'] }, reason: 'Ton choix. Pas encore travaillé', exercises: [{ id: 1, name: 'Presse', kind: 'weighted', alreadyDone: false, last: null }] };
const CHOOSE: Suggestion = { ...PULL, status: 'choose', split: null, reason: 'Première séance\u00a0: choisis le groupe à travailler.', exercises: [] };

const ok = (body: unknown): Reply => ({ status: 200, body });
const home = (suggestion: Reply, extra: Record<string, Reply> = {}) => {
  loggedIn({
    'GET /api/workouts?active=true&limit=1': ok({ items: [], total: 0 }),
    'GET /api/workouts/suggestion': suggestion,
    'GET /api/workouts/suggestion?group=legs': ok(LEGS),
    'GET /api/workouts/suggestion?group=pull': ok(PULL),
    ...extra,
  });
  return renderAt('/');
};
const h1 = (name: string | RegExp) => screen.findByRole('heading', { level: 1, name });
const programme = async () => within(await screen.findByRole('list', { name: 'Au programme' }));
const bouton = (name: string | RegExp) => screen.getByRole('button', { name });
/** Accueil → groupe → nombre → liste, comme au pouce. */
async function jusquAuProgramme(groupe: RegExp, nombre: string) {
  fireEvent.click(await screen.findByRole('link', { name: /^Séance proposée/ }));
  await h1('Tu travailles quoi\u00a0?');
  fireEvent.click(bouton(groupe));
  await h1('Combien de machines\u00a0?');
  fireEvent.click(bouton(nombre));
  return programme();
}
const SIX = Array.from({ length: 6 }, (_, i) => ({ id: 10 + i, name: `Machine ${i + 1}`, kind: 'weighted' as const, alreadyDone: false, last: null }));

// Deux appuis successifs sont deux vrais choix : l'horloge avance d'une seconde à chaque lecture,
// au-delà du rebond de 500 ms. Le test du double appui la règle lui-même.
beforeEach(() => {
  let clock = Date.now();
  vi.spyOn(Date, 'now').mockImplementation(() => (clock += 1000));
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('accueil : une question, trois façons de s’entraîner', () => {
  it('séance proposée, étape par étape : groupe conseillé, nombre, liste, puis la séance', async () => {
    home(ok(PULL));
    expect(await h1('On fait quoi\u00a0?')).toBeInTheDocument();
    const proposee = await screen.findByRole('link', { name: /Conseillé\s: Dos \/ biceps/ });
    fireEvent.click(proposee);

    await h1('Tu travailles quoi\u00a0?');
    expect(screen.getByRole('img', { name: 'Étape 1 sur 3' })).toBeInTheDocument();
    const cartes = screen.getAllByRole('listitem');
    expect(cartes).toHaveLength(4);
    await waitFor(() => expect(screen.getAllByRole('listitem')[0]).toHaveTextContent('Conseillé')); // le conseillé en premier
    expect(screen.getAllByRole('listitem')[0]).toHaveTextContent('Dos / biceps');
    fireEvent.click(bouton(/^Dos \/ biceps/));

    await h1('Combien de machines\u00a0?');
    fireEvent.click(bouton('5 machines'));
    await h1('Dos / biceps');
    const prog = await programme();
    expect(prog.getByText('Tirage horizontal').closest('li')).toHaveTextContent('45 kg × 12 la dernière fois');
    expect(prog.getAllByRole('listitem')).toHaveLength(2);

    fireEvent.click(bouton('Commencer'));
    await h1('Tirage horizontal');
    const { active } = await readState();
    expect(active).toMatchObject({ title: 'Dos / biceps', muscles: ['lats', 'biceps'] });
    expect(active!.exercises.map((e) => [e.exerciseId, e.name])).toEqual([
      [3, 'Tirage horizontal'],
      [4, 'Curl haltères'],
    ]);
  });

  it('retirer une machine tient en un geste et elle n’est pas dans la séance', async () => {
    home(ok(PULL));
    const prog = await jusquAuProgramme(/^Dos/, '5 machines');
    fireEvent.click(prog.getByRole('button', { name: 'Retirer Curl haltères' }));
    expect(prog.queryByText('Curl haltères')).toBeNull();
    fireEvent.click(bouton('Commencer'));
    await h1('Tirage horizontal');
    expect((await readState()).active!.exercises.map((e) => e.exerciseId)).toEqual([3]);
  });

  it('le nombre mis en avant suit l’intensité du profil, puis le dernier choix', async () => {
    home(ok(PULL), { 'GET /api/me': ok({ ...ME, intensity: 'light' }), 'GET /api/workouts/suggestion?group=pull': ok({ ...PULL, exercises: SIX }) });
    fireEvent.click(await screen.findByRole('link', { name: /^Séance proposée/ }));
    await h1('Tu travailles quoi\u00a0?');
    fireEvent.click(bouton(/^Dos/));
    await h1('Combien de machines\u00a0?');
    expect(bouton('3 machines')).toHaveAccessibleDescription('Selon ton intensité');
    fireEvent.click(bouton('4 machines'));
    expect((await programme()).getAllByRole('listitem')).toHaveLength(4);
    expect((await readState()).machineCount).toBe(4);

    fireEvent.click(bouton('Revenir'));
    await h1('Combien de machines\u00a0?');
    expect(bouton('4 machines')).toHaveAccessibleDescription('Comme d’habitude');
    fireEvent.click(bouton('6 ou plus'));
    expect((await programme()).getAllByRole('listitem')).toHaveLength(6);
    expect(screen.getByText('Au-delà de 6, ajoute tes machines pendant la séance.')).toBeInTheDocument();
  });

  it('un autre groupe que le conseillé se choisit en un geste', async () => {
    home(ok(PULL));
    const prog = await jusquAuProgramme(/^Jambes/, '3 machines');
    expect(screen.getByRole('heading', { level: 1, name: 'Jambes' })).toBeInTheDocument();
    expect(prog.getByText('Presse')).toBeInTheDocument();
  });

  it('lien ouvert sans groupe : reprend à la première question', async () => {
    home(ok(PULL));
    cleanup();
    const router = renderAt('/depart/programme');
    await h1('Tu travailles quoi\u00a0?');
    expect(router.state.location.pathname).toBe('/depart/groupe');
  });

  it('séance déjà en cours : les étapes de départ renvoient à l’accueil, rien ne s’y ajoute', async () => {
    home(ok(PULL));
    fireEvent.click(await screen.findByRole('button', { name: /^Noter ma séance/ }));
    await h1('Première machine');
    cleanup();
    const router = renderAt('/depart/programme?groupe=pull');
    await waitFor(() => expect(router.state.location.pathname).toBe('/'));
  });

  it('« Noter ma séance » : liste vide, l’app n’insère aucune machine', async () => {
    home(ok(PULL));
    fireEvent.click(await screen.findByRole('button', { name: /^Noter ma séance/ }));
    expect(await h1('Première machine')).toBeInTheDocument();
    const { active } = await readState();
    expect(active!.exercises).toEqual([]);
    expect(active!.title).toBe('Séance perso');
  });

  it('sans historique : aucun groupe conseillé, les quatre se proposent', async () => {
    home(ok(CHOOSE));
    fireEvent.click(await screen.findByRole('link', { name: /L’app te fait la liste/ }));
    await h1('Tu travailles quoi\u00a0?');
    expect(screen.queryByText('Conseillé')).toBeNull();
    expect(screen.getAllByRole('listitem')).toHaveLength(4);
  });

  it('sans réseau, la dernière proposition reçue s’accepte ; un autre groupe le dit et laisse réessayer', async () => {
    home(ok(PULL));
    await waitFor(async () => expect((await readState()).suggestion?.split?.slug).toBe('pull'));
    cleanup();

    const coupe = { 'GET /api/workouts?active=true&limit=1': 'network-error', 'GET /api/workouts/suggestion?group=pull': 'network-error', 'GET /api/workouts/suggestion?group=legs': 'network-error' } as const;
    home('network-error', coupe);
    fireEvent.click(await screen.findByRole('link', { name: /^Séance proposée/ }));
    await h1('Tu travailles quoi\u00a0?');
    fireEvent.click(bouton(/^Jambes/));
    await h1('Combien de machines\u00a0?');
    fireEvent.click(bouton('5 machines'));
    expect(await screen.findByRole('alert')).toHaveTextContent('Pas de connexion réseau.');
    expect(bouton('Réessayer')).toBeInTheDocument();
    cleanup();

    home('network-error', coupe);
    await jusquAuProgramme(/^Dos/, '5 machines');
    fireEvent.click(bouton('Commencer'));
    await h1('Tirage horizontal');
    expect((await readState()).active!.exercises).toHaveLength(2);
  });

  it('sans réseau ni proposition gardée : noter sa séance reste possible', async () => {
    home('network-error');
    expect(await screen.findByRole('button', { name: /^Noter ma séance/ })).toBeEnabled();
  });
});

describe('accueil : séance restée ouverte sur le serveur', () => {
  it('rien ne se touche tant que la réponse peut pousser les choix ; « Reprendre » arrive en premier', async () => {
    const OUVERTE = { id: 'w9', startedAt: '2026-12-22T17:00:00.000Z', finishedAt: null, note: null, exerciseCount: 1, split: null, hasPr: false };
    let repondre: (r: Response) => void = () => {};
    const fetchMock = loggedIn({ 'GET /api/workouts/suggestion': ok(PULL) });
    const servi = fetchMock.getMockImplementation()!;
    fetchMock.mockImplementation((url: string, init?: RequestInit) =>
      url === '/api/workouts?active=true&limit=1' ? new Promise<Response>((r) => (repondre = r)) : servi(url, init),
    );
    renderAt('/');
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith('/api/workouts?active=true&limit=1', expect.anything()));
    const choix = document.querySelector('.choix-jour')!;
    expect(choix).toHaveAttribute('inert');

    repondre(new Response(JSON.stringify({ items: [OUVERTE], total: 1 }), { status: 200 }));
    const liens = await screen.findByRole('link', { name: /^Reprendre ma séance/ });
    expect(choix.firstElementChild).toBe(liens);
    expect(choix).not.toHaveAttribute('inert');
  });
});

describe('accueil : séance en pause', () => {
  it('passe avant le reste : reprendre, ou terminer sans reprendre', async () => {
    home(ok(PULL));
    await jusquAuProgramme(/^Dos/, '5 machines');
    fireEvent.click(bouton('Commencer'));
    await h1('Tirage horizontal');
    fireEvent.click(screen.getByRole('link', { name: 'Mettre la séance en pause' }));

    const sc = within(await screen.findByRole('region', { name: 'Dos / biceps' }));
    expect(sc.getByText('En pause, 0 machine sur 2')).toBeInTheDocument();
    expect(sc.getByText(/^Commencée il y a \d+ min$/)).toBeInTheDocument();
    expect(within(screen.getByRole('region', { name: 'Reste à faire' })).getAllByRole('listitem')).toHaveLength(2);
    expect(screen.getByRole('link', { name: 'Reprendre la séance' })).toHaveAttribute('href', expect.stringMatching(/^\/seance\//));

    fireEvent.click(bouton('Terminer sans reprendre'));
    expect(await h1('On fait quoi\u00a0?')).toBeInTheDocument();
    expect((await readState()).active).toBeNull();
  });
});

describe('départ : retour du téléphone et double appui', () => {
  it('un double appui sur un groupe ne choisit pas aussi le nombre qui arrive au même endroit', async () => {
    home(ok(PULL));
    fireEvent.click(await screen.findByRole('link', { name: /^Séance proposée/ }));
    await h1('Tu travailles quoi\u00a0?');
    let now = Date.now();
    vi.mocked(Date.now).mockImplementation(() => now);
    fireEvent.click(bouton(/^Dos \/ biceps/));
    await h1('Combien de machines\u00a0?');
    now += 499;
    fireEvent.click(bouton('5 machines')); // second appui du double appui : ignoré
    expect(screen.getByRole('heading', { level: 1, name: 'Combien de machines\u00a0?' })).toBeInTheDocument();
    now += 1;
    fireEvent.click(bouton('5 machines'));
    await h1('Dos / biceps');
  });

  it('le nombre choisi passe par l’adresse : la liste ne dépend pas de l’écriture sur le téléphone', async () => {
    const router = home(ok(PULL), { 'GET /api/workouts/suggestion?group=pull': ok({ ...PULL, exercises: SIX }) });
    const prog = await jusquAuProgramme(/^Dos/, '3 machines');
    expect(router.state.location.search).toContain('machines=3');
    expect(prog.getAllByRole('listitem')).toHaveLength(3);
  });

  it('séance finie : le retour du téléphone depuis le bilan ne repose pas les questions du départ', async () => {
    const router = home(ok(PULL));
    await jusquAuProgramme(/^Dos/, '5 machines');
    fireEvent.click(bouton('Commencer'));
    await h1('Tirage horizontal');
    await act(() => finishWorkout());
    await act(() => router.navigate(-1)); // l'entrée d'avant : « Combien de machines ? »
    expect(await h1('On fait quoi\u00a0?')).toBeInTheDocument();
  });
});
