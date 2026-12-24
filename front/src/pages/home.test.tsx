import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Suggestion } from '../api';
import { loggedIn, ME, renderAt, type Reply } from '../test-utils';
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
  renderAt('/');
};
const scene = () => screen.findByRole('region', { name: 'Dos / biceps' });
const programme = () => within(screen.getByRole('region', { name: 'Au programme' }));
const startButton = () => screen.getByRole('button', { name: 'Commencer' });

afterEach(() => vi.unstubAllGlobals());

describe('séance proposée sur l’accueil', () => {
  it('affiche le groupe, la raison et la dernière fois ; l’accepter ouvre la séance avec ses exercices', async () => {
    home(ok(PULL));
    const sc = within(await scene());
    expect(sc.getByRole('heading', { level: 1, name: 'Dos / biceps' })).toBeInTheDocument();
    expect(sc.getByText(PULL.reason)).toBeInTheDocument();
    expect(sc.getByText('2 machines')).toBeInTheDocument();
    const prog = programme();
    expect(prog.getByText('Tirage horizontal').closest('li')).toHaveTextContent('45 kg × 12');
    expect(prog.getByText('Curl haltères').closest('li')).toHaveTextContent('Première fois');
    expect(prog.getByText('Faite 3 fois · Dos en épaisseur')).toBeInTheDocument(); // raison du choix

    fireEvent.click(startButton());
    await screen.findByRole('button', { name: 'Terminer' }); // écran de séance
    expect(screen.getByText('Dos / biceps')).toBeInTheDocument(); // nom de la séance
    const { active } = await readState();
    expect(active).toMatchObject({ title: 'Dos / biceps', muscles: ['lats', 'biceps'] });
    expect(active!.exercises.map((e) => [e.exerciseId, e.name])).toEqual([
      [3, 'Tirage horizontal'],
      [4, 'Curl haltères'],
    ]);
  });

  it('retirer un exercice tient en un geste et il n’est pas dans la séance', async () => {
    home(ok(PULL));
    await scene();
    fireEvent.click(programme().getByRole('button', { name: 'Retirer Curl haltères' }));
    expect(programme().queryByText('Curl haltères')).toBeNull();
    expect(screen.getByText('1 machine')).toBeInTheDocument();
    fireEvent.click(startButton());
    await screen.findByRole('button', { name: 'Terminer' });
    expect((await readState()).active!.exercises.map((e) => e.exerciseId)).toEqual([3]);
  });

  it('sans choix fait sur le téléphone, l’intensité du profil règle le nombre de machines', async () => {
    const six = Array.from({ length: 6 }, (_, i) => ({ id: 10 + i, name: `Machine ${i + 1}`, kind: 'weighted' as const, alreadyDone: false, last: null }));
    home(ok({ ...PULL, exercises: six }), { 'GET /api/me': ok({ ...ME, intensity: 'light' }) });
    await scene();
    const nombre = within(screen.getByRole('radiogroup', { name: 'Combien de machines\u00a0?' }));
    await waitFor(() => expect(nombre.getByRole('radio', { name: '3' })).toHaveAttribute('aria-checked', 'true'));
    expect(programme().getAllByRole('listitem')).toHaveLength(3);
    // Un choix fait au départ gagne sur l'intensité.
    fireEvent.click(nombre.getByRole('radio', { name: '4' }));
    await waitFor(() => expect(programme().getAllByRole('listitem')).toHaveLength(4));
    expect((await readState()).machineCount).toBe(4);
  });

  it('« Combien de machines ? » coupe la liste tout de suite et le choix est retenu', async () => {
    const six = Array.from({ length: 6 }, (_, i) => ({ id: 10 + i, name: `Machine ${i + 1}`, kind: 'weighted' as const, alreadyDone: false, last: null }));
    home(ok({ ...PULL, exercises: six }));
    await scene();
    const nombre = within(screen.getByRole('radiogroup', { name: 'Combien de machines\u00a0?' }));
    // Défaut : 5 (pas encore d'intensité dans le profil).
    expect(nombre.getByRole('radio', { name: '5' })).toHaveAttribute('aria-checked', 'true');
    expect(programme().getAllByRole('listitem')).toHaveLength(5);

    fireEvent.click(nombre.getByRole('radio', { name: '3' }));
    await waitFor(() => expect(programme().getAllByRole('listitem')).toHaveLength(3));
    expect(screen.getByText('3 machines')).toBeInTheDocument();
    expect((await readState()).machineCount).toBe(3);

    fireEvent.click(nombre.getByRole('radio', { name: '6 ou plus' }));
    await waitFor(() => expect(programme().getAllByRole('listitem')).toHaveLength(6));
    expect(programme().getByText('Au-delà de 6, ajoute tes machines pendant la séance.')).toBeInTheDocument();

    fireEvent.click(startButton());
    await screen.findByRole('button', { name: 'Terminer' });
    expect((await readState()).active!.exercises).toHaveLength(6);
  });

  it('« Changer » ouvre les autres groupes ; un groupe se choisit en un geste', async () => {
    home(ok(PULL));
    await scene();
    expect(screen.queryByRole('group', { name: 'Autre groupe' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Changer' }));
    const others = within(screen.getByRole('group', { name: 'Autre groupe' }));
    expect(others.queryByRole('button', { name: 'Dos / biceps' })).toBeNull();
    fireEvent.click(others.getByRole('button', { name: 'Jambes' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Jambes' })).toBeInTheDocument();
    expect(programme().getByText('Presse')).toBeInTheDocument();
  });

  it('onglet Perso : liste vide, l’app n’insère aucune machine, et l’onglet est retenu', async () => {
    home(ok(PULL));
    await scene();
    const tabs = within(screen.getByRole('tablist', { name: 'Façon de faire la séance' }));
    expect(tabs.getByRole('tab', { name: 'Proposée' })).toHaveAttribute('aria-selected', 'true');
    fireEvent.click(tabs.getByRole('tab', { name: 'Perso' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Séance perso' })).toBeInTheDocument();
    expect(screen.getByRole('tabpanel')).toHaveTextContent('Rien n’est proposé.');
    expect(screen.queryByRole('region', { name: 'Au programme' })).toBeNull();
    expect((await readState()).departMode).toBe('perso');

    fireEvent.click(screen.getByRole('button', { name: 'Commencer à vide' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Liste vide' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Première machine' })).toBeInTheDocument();
    const { active } = await readState();
    expect(active!.exercises).toEqual([]);
    expect(active!.title).toBe('Séance perso');
  });

  it('sans historique, demande le groupe puis le propose', async () => {
    home(ok(CHOOSE));
    expect(await screen.findByRole('heading', { level: 1, name: 'Quel groupe\u00a0?' })).toBeInTheDocument();
    expect(screen.getByText('Première séance')).toBeInTheDocument();
    expect(screen.getByText('Choisis, l’app proposera la suite.')).toBeInTheDocument();
    // Comme la maquette : quatre groupes, ni bouton d'action ni dernière séance.
    expect(screen.queryByRole('button', { name: /^Commencer/ })).toBeNull();
    const groupes = within(screen.getByRole('region', { name: 'Groupe du jour' }));
    fireEvent.click(groupes.getByRole('button', { name: 'Dos / biceps' }));
    expect(await scene()).toBeInTheDocument();
    expect(programme().getByText('Tirage horizontal')).toBeInTheDocument();
  });

  it('sans réseau, la dernière proposition reçue reste affichée et s’accepte', async () => {
    home(ok(PULL));
    await scene();
    await waitFor(async () => expect((await readState()).suggestion?.split?.slug).toBe('pull'));
    cleanup();

    home('network-error', { 'GET /api/workouts?active=true&limit=1': 'network-error' });
    await scene();
    expect(screen.getByText('Hors ligne : dernière proposition reçue.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Changer' }));
    expect(within(screen.getByRole('group', { name: 'Autre groupe' })).getByRole('button', { name: 'Jambes' })).toBeDisabled();
    fireEvent.click(startButton());
    await screen.findByRole('button', { name: 'Terminer' });
    expect((await readState()).active!.exercises).toHaveLength(2);
  });

  it('sans réseau ni proposition gardée : le dit, la séance libre reste possible', async () => {
    home('network-error');
    expect(await screen.findByRole('alert')).toHaveTextContent('Pas de connexion réseau.');
    expect(screen.getByRole('heading', { level: 1, name: 'Proposition indisponible' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Commencer une séance' })).toBeEnabled();
  });
});

describe('accueil : séance restée ouverte sur le serveur', () => {
  it('le programme attend la réponse : le bloc « Reprendre » ne le pousse pas après coup', async () => {
    const OUVERTE = { id: 'w9', startedAt: '2026-12-22T17:00:00.000Z', finishedAt: null, note: null, exerciseCount: 1, split: null, hasPr: false };
    let repondre: (r: Response) => void = () => {};
    const fetchMock = loggedIn({ 'GET /api/workouts/suggestion': ok(PULL) });
    const servi = fetchMock.getMockImplementation()!;
    fetchMock.mockImplementation((url: string, init?: RequestInit) =>
      url === '/api/workouts?active=true&limit=1' ? new Promise<Response>((r) => (repondre = r)) : servi(url, init),
    );
    renderAt('/');

    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith('/api/workouts/suggestion', expect.anything()));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith('/api/workouts?active=true&limit=1', expect.anything()));
    await new Promise((r) => setTimeout(r, 50)); // la proposition est arrivée, pas la séance ouverte
    // Encore le gabarit : textes masqués, rien à toucher.
    expect(screen.queryByText('Tirage horizontal')).toBeNull();
    expect(screen.queryByRole('link', { name: 'Reprendre cette séance' })).toBeNull();

    repondre(new Response(JSON.stringify({ items: [OUVERTE], total: 1 }), { status: 200 }));
    expect(await screen.findByRole('link', { name: 'Reprendre cette séance' })).toBeInTheDocument();
    expect(programme().getByText('Tirage horizontal')).toBeInTheDocument(); // arrivés ensemble
  });
});

describe('accueil : dernière séance et séance en pause', () => {
  const LAST = {
    items: [
      { id: 'w2', startedAt: '2026-12-19T17:00:00.000Z', finishedAt: '2026-12-19T17:52:00.000Z', note: null, exerciseCount: 5, split: { slug: 'push', name: 'Pecs / triceps' }, hasPr: true },
    ],
    total: 1,
  };

  it('affiche la dernière séance terminée avec ses vrais chiffres', async () => {
    home(ok(PULL), { 'GET /api/workouts?limit=5': ok(LAST) });
    await scene();
    const card = within(await screen.findByRole('region', { name: 'Dernière séance' }));
    expect(card.getByText('Pecs / triceps')).toBeInTheDocument();
    expect(card.getByText('5 exercices, 52 min')).toBeInTheDocument();
    expect(card.getByText('PR battu')).toBeInTheDocument();
  });

  it('une séance en pause passe avant la proposition : reprendre, ou terminer sans reprendre', async () => {
    home(ok(PULL));
    await scene();
    fireEvent.click(startButton());
    await screen.findByRole('button', { name: 'Terminer' });
    fireEvent.click(screen.getByRole('link', { name: 'Mettre la séance en pause' }));

    const sc = within(await screen.findByRole('region', { name: 'Dos / biceps' }));
    expect(sc.getByText('En pause, 0 exercice sur 2')).toBeInTheDocument();
    expect(sc.getByText(/^Commencée il y a \d+ min$/)).toBeInTheDocument();
    expect(within(screen.getByRole('region', { name: 'Reste à faire' })).getAllByRole('listitem')).toHaveLength(2);
    expect(screen.getByRole('link', { name: 'Reprendre la séance' })).toHaveAttribute('href', expect.stringMatching(/^\/seance\//));

    fireEvent.click(screen.getByRole('button', { name: 'Terminer sans reprendre' }));
    expect(await screen.findByRole('button', { name: 'Commencer' })).toBeInTheDocument();
    expect((await readState()).active).toBeNull();
  });
});
