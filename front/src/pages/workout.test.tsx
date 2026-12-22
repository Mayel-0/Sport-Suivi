import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ExerciseStats } from '../api';
import { ME, renderAt } from '../test-utils';
import { readState, transact } from '../workout/store';
import { flush } from '../workout/sync';

const PEC_DECK = { id: 7, name: 'Pec deck (butterfly)', originalName: 'Butterfly', equipment: 'machine', equipmentName: 'Machine', kind: 'weighted', isCustom: false, primaryMuscles: [], secondaryMuscles: [] };
const STATS: ExerciseStats = {
  last: { workoutId: 'w0', date: '2026-12-18T18:00:00.000Z', sets: [{ weightKg: 60, reps: 10 }, { weightKg: 60, reps: 8 }], best: { weightKg: 60, reps: 10 } },
  pr: { weightKg: 70, reps: 4, workoutId: 'w0', date: '2026-12-18T18:00:00.000Z' },
  e1rm: { weightKg: 60, reps: 10, valueKg: 80, workoutId: 'w0', date: '2026-12-18T18:00:00.000Z' },
  history: [],
};
const WRITE_PATH = /^\/(workouts|workout-exercises|sets)/;

interface Received {
  method: string;
  path: string;
  body: Record<string, unknown> | undefined;
}

/**
 * Faux serveur. Le catalogue et les stats répondent toujours (cache du service worker) ;
 * les écritures de séance échouent tant que `network` vaut 'down'.
 */
function fakeServer() {
  const server = { network: 'down' as 'down' | 'up' | 'lose-next-response', received: [] as Received[], loggedIn: true };
  const json = (status: number, body?: unknown) => new Response(body === undefined ? null : JSON.stringify(body), { status });
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const method = init?.method ?? 'GET';
      const path = url.replace(/^\/api/, '');
      if (path === '/me') return server.loggedIn ? json(200, ME) : json(401, { error: 'Non connecté' });
      if (path === '/health') return json(200, { status: 'ok', db: 'ok' });
      if (path.startsWith('/exercises?')) return json(200, { items: [PEC_DECK], total: 1 });
      if (path === '/exercises/7/stats') return json(200, STATS);
      if (path === '/auth/logout') {
        server.loggedIn = false;
        return json(204);
      }
      if (!WRITE_PATH.test(path)) return json(404, { error: 'Ressource introuvable' });
      if (server.network === 'down') throw new TypeError('Failed to fetch');
      server.received.push({ method, path, body: init?.body ? JSON.parse(String(init.body)) : undefined });
      if (server.network === 'lose-next-response') {
        server.network = 'up';
        throw new TypeError('Failed to fetch'); // enregistré côté serveur, réponse perdue
      }
      return json(method === 'POST' ? 201 : method === 'DELETE' ? 204 : 200, {});
    }),
  );
  return server;
}

async function startAndAddPecDeck() {
  renderAt('/');
  const start = await screen.findByRole('button', { name: 'Commencer une séance' });
  await waitFor(() => expect(start).toBeEnabled()); // données locales lues
  fireEvent.click(start);
  await screen.findByRole('heading', { level: 1, name: 'Séance en cours' });
  fireEvent.change(screen.getByLabelText('Rechercher'), { target: { value: 'pec' } });
  fireEvent.click(await screen.findByRole('button', { name: 'Ajouter Pec deck (butterfly)' }));
  return screen.findByRole('region', { name: 'Pec deck (butterfly)' });
}

const pendingText = () => screen.getAllByRole('status').map((s) => s.textContent).join(' ');

afterEach(() => vi.unstubAllGlobals());

describe('séance en cours sans réseau', () => {
  it('affiche la dernière fois et le PR, préremplit, valide une série identique en un geste et signale le PR', async () => {
    fakeServer();
    const block = within(await startAndAddPecDeck());

    expect(await block.findByText('60 kg × 10 · 60 kg × 8')).toBeInTheDocument();
    expect(block.getByText('70 kg × 4')).toBeInTheDocument();
    expect(block.getByText('80 kg')).toBeInTheDocument();

    // Prérempli avec la première série de la dernière fois.
    fireEvent.click(block.getByRole('button', { name: 'Valider 60 kg × 10' }));
    await waitFor(() => expect(block.getAllByRole('listitem')).toHaveLength(1));
    // Puis avec la série qu'on vient de faire : un seul geste pour la refaire.
    fireEvent.click(block.getByRole('button', { name: 'Valider 60 kg × 10' }));
    await waitFor(() => expect(block.getAllByRole('listitem')).toHaveLength(2));

    fireEvent.change(block.getByLabelText('Poids (kg)'), { target: { value: '72,5' } });
    fireEvent.change(block.getByLabelText('Répétitions'), { target: { value: '4' } });
    fireEvent.click(block.getByRole('button', { name: 'Valider 72,5 kg × 4' }));
    expect(await block.findByText('Nouveau PR : 72,5 kg × 4')).toBeInTheDocument();
    expect(block.getAllByText(/Nouveau PR/)).toHaveLength(2); // la ligne de la série + l'annonce
  });

  it('une séance saisie réseau coupé arrive une seule fois, dans l’ordre, quand le réseau revient', async () => {
    const server = fakeServer();
    const block = within(await startAndAddPecDeck());
    fireEvent.click(await block.findByRole('button', { name: 'Valider 60 kg × 10' }));
    await waitFor(() => expect(block.getAllByRole('listitem')).toHaveLength(1));
    fireEvent.click(block.getByRole('button', { name: 'Valider 60 kg × 10' }));
    await waitFor(() => expect(block.getAllByRole('listitem')).toHaveLength(2));
    fireEvent.click(screen.getByRole('button', { name: 'Terminer la séance' }));

    await screen.findByRole('button', { name: 'Commencer une séance' });
    await waitFor(() => expect(pendingText()).toContain('5 modifications en attente d’envoi'));
    expect(server.received).toEqual([]);

    // Le réseau revient, mais la réponse au premier envoi se perd : il est renvoyé à l'identique.
    server.network = 'lose-next-response';
    await flush();
    await flush();
    await waitFor(() => expect(pendingText()).not.toContain('en attente'));

    const [first, replay, ...rest] = server.received;
    expect(replay).toEqual(first);
    expect(rest.map((r) => `${r.method} ${r.path.replace(/[0-9a-f-]{36}/g, ':id')}`)).toEqual([
      'POST /workouts/:id/exercises',
      'POST /workout-exercises/:id/sets',
      'POST /workout-exercises/:id/sets',
      'PATCH /workouts/:id',
    ]);
    const workoutId = first.body!.id;
    expect(rest[0].path).toBe(`/workouts/${workoutId}/exercises`);
    expect(rest[1].body).toMatchObject({ weightKg: 60, reps: 10, isWarmup: false, isValidated: true });
    expect(rest[1].body!.id).not.toBe(rest[2].body!.id);

    // Plus rien à envoyer : un nouvel essai n'envoie rien de plus.
    await flush();
    expect(server.received).toHaveLength(6);
  });

  it('fermer l’app en pleine séance ne perd rien', async () => {
    fakeServer();
    const block = within(await startAndAddPecDeck());
    fireEvent.click(await block.findByRole('button', { name: 'Valider 60 kg × 10' }));
    await waitFor(() => expect(block.getAllByRole('listitem')).toHaveLength(1));

    // Ce qui est dans IndexedDB, pas en mémoire.
    const saved = await readState();
    expect(saved.active?.exercises[0]).toMatchObject({ name: 'Pec deck (butterfly)', sets: [{ weightKg: 60, reps: 10 }] });
    expect(saved.active?.exercises[0].previous?.pr).toMatchObject({ weightKg: 70 });
    expect(saved.outbox).toHaveLength(3);

    renderAt(`/seance/${saved.active!.id}`);
    expect(await screen.findAllByText('60 kg × 10')).not.toHaveLength(0);
  });

  it('supprimer une série la retire et envoie la suppression', async () => {
    fakeServer();
    const block = within(await startAndAddPecDeck());
    fireEvent.click(await block.findByRole('button', { name: 'Valider 60 kg × 10' }));
    fireEvent.click(await block.findByRole('button', { name: 'Supprimer la série 1' }));
    await waitFor(() => expect(block.queryAllByRole('listitem')).toHaveLength(0));
    const { outbox } = await readState();
    expect(outbox.at(-1)).toMatchObject({ method: 'DELETE', path: expect.stringMatching(/^\/sets\//) });
  });
});

describe('compte et données locales', () => {
  it('s’ouvre hors ligne avec le dernier compte connu', async () => {
    localStorage.setItem('sport-suivi:me', JSON.stringify(ME));
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new TypeError('Failed to fetch'))));
    const router = renderAt('/');
    expect(await screen.findByRole('button', { name: 'Commencer une séance' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/');
  });

  it('prévient avant la déconnexion s’il reste des envois, puis efface tout', async () => {
    fakeServer();
    await startAndAddPecDeck();
    fireEvent.click(screen.getByRole('link', { name: 'Profil' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Se déconnecter' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('2 modifications de séance pas encore envoyées');
    fireEvent.click(screen.getByRole('button', { name: 'Se déconnecter quand même' }));
    await screen.findByRole('heading', { level: 1, name: 'Connexion' });
    expect(await readState()).toEqual({ owner: null, active: null, outbox: [], rejected: [] });
    expect(localStorage.getItem('sport-suivi:me')).toBeNull();
  });

  it('efface les données locales d’un autre compte sans jamais les envoyer', async () => {
    const server = fakeServer();
    server.network = 'up';
    await transact(() => ({
      owner: 'quelqu-un-d-autre',
      active: { id: 'a', startedAt: '2026-12-20T10:00:00.000Z', exercises: [] },
      outbox: [{ id: 'op', method: 'POST', path: '/workouts', body: { id: 'a' } }],
      rejected: [],
    }));
    renderAt('/');
    await screen.findByRole('button', { name: 'Commencer une séance' });
    await waitFor(async () => expect((await readState()).owner).toBe(ME.id));
    expect((await readState()).outbox).toEqual([]);
    expect(server.received).toEqual([]);
  });

  it('signale un envoi refusé par le serveur', async () => {
    fakeServer();
    await transact((s) => ({ ...s, rejected: [{ id: 'op', method: 'POST', path: '/workouts', error: 'Une séance est déjà en cours' }] }));
    renderAt('/');
    expect(await screen.findByRole('alert')).toHaveTextContent('1 modification refusée par le serveur : Une séance est déjà en cours');
  });
});
