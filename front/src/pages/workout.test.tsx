import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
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
/** Proposition d'un compte sans historique (testée dans home.test.tsx). */
/** Réponse de notre API : du JSON, comme Express. */
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8' } });
/** Page d'erreur de Cloudflare ou de Nginx. */
const html = (status: number) => new Response('<html><body>Erreur</body></html>', { status, headers: { 'Content-Type': 'text/html' } });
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
  const server = {
    network: 'down' as 'down' | 'up' | 'lose-next-response',
    received: [] as Received[],
    loggedIn: true,
    /** Réponses imposées aux prochaines écritures (refus, page d'un intermédiaire…). */
    nextWrites: [] as Response[],
    /** GET hors écritures de séance : séance ouverte côté serveur, détail… */
    extra: {} as Record<string, unknown>,
  };
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const method = init?.method ?? 'GET';
      const path = url.replace(/^\/api/, '');
      if (path === '/me') return server.loggedIn ? json(200, ME) : json(401, { error: 'Non connecté' });
      if (path === '/health') return json(200, { status: 'ok', db: 'ok' });
      if (path.startsWith('/exercises?')) return json(200, { items: [PEC_DECK], total: 1 });
      if (path === '/exercises/7/stats') return json(200, server.extra[path] ?? STATS);
      if (method === 'GET' && path in server.extra) return json(200, server.extra[path]);
      if (method === 'GET' && path === '/workouts?active=true&limit=1') return json(200, { items: [], total: 0 });
      // Proposition indisponible : l'accueil offre la séance libre (sans historique, il ne propose que les groupes).
      if (method === 'GET' && path.startsWith('/workouts/suggestion')) return json(503, { error: 'Indisponible' });
      if (method === 'GET' && path.startsWith('/workouts?limit=')) return json(200, { items: [], total: 0 });
      if (path === '/auth/logout') {
        server.loggedIn = false;
        return json(200, {});
      }
      if (!WRITE_PATH.test(path)) return json(404, { error: 'Ressource introuvable' });
      if (server.network === 'down') throw new TypeError('Failed to fetch');
      const forced = server.nextWrites.shift();
      if (forced) return forced;
      server.received.push({ method, path, body: init?.body ? JSON.parse(String(init.body)) : undefined });
      if (server.network === 'lose-next-response') {
        server.network = 'up';
        throw new TypeError('Failed to fetch'); // enregistré côté serveur, réponse perdue
      }
      return json(method === 'POST' ? 201 : 200, {});
    }),
  );
  return server;
}

async function startAndAddPecDeck(startLabel = 'Commencer une séance') {
  renderAt('/');
  await screen.findByRole('heading', { level: 1, name: 'Proposition indisponible' }); // proposition demandée
  const start = await screen.findByRole('button', { name: startLabel });
  await waitFor(() => expect(start).toBeEnabled()); // données locales lues
  fireEvent.click(start);
  await screen.findByRole('heading', { level: 1, name: 'Liste vide' });
  fireEvent.change(screen.getByLabelText('Chercher'), { target: { value: 'pec' } });
  fireEvent.click(await screen.findByRole('button', { name: 'Ajouter Pec deck (butterfly)' }));
  return screen.findByRole('region', { name: 'Pec deck (butterfly)' });
}

/** Terminer puis enregistrer, depuis la feuille de fin, puis fermer le bilan (retour à l'accueil). */
async function finish() {
  fireEvent.click(screen.getByRole('button', { name: 'Terminer' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Terminer et enregistrer' }));
  await screen.findByRole('heading', { level: 1, name: 'Séance finie' });
  fireEvent.click(screen.getByRole('link', { name: 'Fermer' }));
}

const pendingText = () => screen.getAllByRole('status').map((s) => s.textContent).join(' ');

// Dans ces tests, deux appuis successifs sont deux vraies séries : l'horloge avance d'une
// seconde à chaque lecture, au-delà du rebond de 500 ms. Le test du rebond la règle lui-même.
beforeEach(() => {
  let clock = Date.now();
  vi.spyOn(Date, 'now').mockImplementation(() => (clock += 1000));
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('séance en cours sans réseau', () => {
  it('affiche la dernière fois et le PR, préremplit, valide une série identique en un geste et signale le PR', async () => {
    fakeServer();
    const block = within(await startAndAddPecDeck());

    const reperes = within(await block.findByRole('region', { name: 'Repères' }));
    expect(await reperes.findByText('60 kg × 10')).toBeInTheDocument();
    expect(reperes.getByText('70 kg × 4')).toBeInTheDocument();
    expect(block.getByText('60 kg × 10', { selector: 'b' })).toBeInTheDocument(); // série 1 la dernière fois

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
    expect(block.getAllByText(/Nouveau PR/)).toHaveLength(2); // le bloc record + l'annonce
    expect(block.getByText('Avant : 70 kg × 4, le 18 déc.')).toBeInTheDocument();
    expect(block.getByRole('button', { name: 'Corriger la série 3, 72,5 kg × 4' })).toHaveTextContent('PR');
  });

  it('fin de liste : « Ajouter une machine » et « Terminer » à la place de « Ensuite »', async () => {
    fakeServer();
    const block = within(await startAndAddPecDeck());
    expect(block.queryByRole('button', { name: /Ensuite/ })).toBeNull();
    fireEvent.click(block.getByRole('button', { name: 'Terminer la séance' }));
    expect(await screen.findByRole('button', { name: 'Terminer et enregistrer' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Fermer' }));
    fireEvent.click(block.getByRole('button', { name: 'Ajouter une machine' }));
    expect(await screen.findByLabelText('Chercher')).toBeInTheDocument();
    // Machine déjà dans la séance (ajoutée à la main) : jamais reproposée.
    expect(await screen.findByText('Aucune machine trouvée.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Ajouter Pec deck (butterfly)' })).toBeNull();
  });

  it('garder la séance du jour dans Mes séances, sans réseau : envoyée après la fin, reliée à la séance', async () => {
    fakeServer();
    const block = within(await startAndAddPecDeck());
    fireEvent.click(await block.findByRole('button', { name: 'Valider 60 kg × 10' }));
    await waitFor(() => expect(block.getAllByRole('listitem')).toHaveLength(1));
    const workoutId = (await readState()).active!.id;
    fireEvent.click(screen.getByRole('button', { name: 'Terminer' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Garder dans Mes séances' }));
    fireEvent.change(screen.getByLabelText('Nom de la séance'), { target: { value: 'Pecs rapides' } });
    fireEvent.click(screen.getByRole('button', { name: 'Terminer et enregistrer' }));

    await waitFor(async () => expect((await readState()).saved).toHaveLength(1));
    const { saved, outbox } = await readState();
    expect(saved![0]).toMatchObject({ name: 'Pecs rapides', exercises: [{ exerciseId: 7, last: { weightKg: 60, reps: 10 } }] });
    const fin = outbox.findIndex((o) => o.method === 'PATCH' && o.path === `/workouts/${workoutId}`);
    const garde = outbox.findIndex((o) => o.path === '/saved-workouts');
    expect(fin).toBeGreaterThanOrEqual(0);
    expect(garde).toBeGreaterThan(fin);
    expect(outbox[garde].body).toMatchObject({ name: 'Pecs rapides', exerciseIds: [7], fromWorkoutId: workoutId });
  });

  it('une séance saisie réseau coupé arrive une seule fois, dans l’ordre, quand le réseau revient', async () => {
    const server = fakeServer();
    const block = within(await startAndAddPecDeck());
    fireEvent.click(await block.findByRole('button', { name: 'Valider 60 kg × 10' }));
    await waitFor(() => expect(block.getAllByRole('listitem')).toHaveLength(1));
    fireEvent.click(block.getByRole('button', { name: 'Valider 60 kg × 10' }));
    await waitFor(() => expect(block.getAllByRole('listitem')).toHaveLength(2));
    await finish();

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
    expect(rest[1].body).toMatchObject({ weightKg: 60, reps: 10, isWarmup: false, isValidated: true, performedAt: expect.any(String) });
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

  it('supprimer une série la retire tout de suite, « Annuler » la rend, sinon la suppression part', async () => {
    fakeServer();
    const block = within(await startAndAddPecDeck());
    fireEvent.click(await block.findByRole('button', { name: 'Valider 60 kg × 10' }));
    fireEvent.click(await block.findByRole('button', { name: 'Corriger la série 1, 60 kg × 10' }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Supprimer la série' }));
    await waitFor(() => expect(block.queryAllByRole('listitem')).toHaveLength(0));

    fireEvent.click(screen.getByRole('button', { name: 'Annuler' }));
    await waitFor(() => expect(block.getAllByRole('listitem')).toHaveLength(1));
    expect((await readState()).outbox.some((op) => op.method === 'DELETE')).toBe(false);

    fireEvent.click(block.getByRole('button', { name: 'Corriger la série 1, 60 kg × 10' }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Supprimer la série' }));
    expect(await screen.findByText('Série supprimée')).toBeInTheDocument();
    await finish(); // terminer confirme la suppression en attente
    const { outbox } = await readState();
    expect(outbox.at(-2)).toMatchObject({ method: 'DELETE', path: expect.stringMatching(/^\/sets\//) });
  });

  it('une série validée, échauffement compris, se corrige : poids, reps et échauffement', async () => {
    fakeServer();
    const block = within(await startAndAddPecDeck());
    await block.findByRole('button', { name: 'Valider 60 kg × 10' }); // dernière fois arrivée
    fireEvent.click(block.getByRole('button', { name: 'Échauffement', pressed: false }));
    fireEvent.change(block.getByLabelText('Poids (kg)'), { target: { value: '30' } });
    fireEvent.click(block.getByRole('button', { name: 'Valider 30 kg × 10' }));
    const warmup = await block.findByRole('button', { name: 'Corriger l’échauffement, 30 kg × 10' });

    // Correction de l'échauffement : 35 kg, et ce n'en était pas un.
    fireEvent.click(warmup);
    const sheet = within(screen.getByRole('dialog', { name: 'Corriger l’échauffement' }));
    fireEvent.change(sheet.getByLabelText('Poids (kg)'), { target: { value: '35' } });
    fireEvent.click(sheet.getByRole('button', { name: 'Échauffement', pressed: true }));
    fireEvent.click(sheet.getByRole('button', { name: 'Enregistrer' }));
    expect(await block.findByRole('button', { name: 'Corriger la série 1, 35 kg × 10' })).toBeInTheDocument();
    // La feuille se ferme après la mise à jour de la série : on attend sa fermeture.
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    const { outbox, active } = await readState();
    expect(active!.exercises[0].sets[0]).toMatchObject({ weightKg: 35, reps: 10, isWarmup: false });
    expect(outbox.at(-1)).toMatchObject({ method: 'PATCH', body: { weightKg: 35, reps: 10, isWarmup: false } });
  });
});

describe('type de séries', () => {
  it('facultatif : se choisit, se retire en touchant à nouveau, et ne bloque jamais la saisie', async () => {
    fakeServer();
    const block = within(await startAndAddPecDeck());
    await block.findByRole('button', { name: 'Valider 60 kg × 10' });
    const types = within(block.getByRole('group', { name: 'Tes séries' }));
    expect(types.getByRole('button', { name: 'Progressif', pressed: false })).toBeInTheDocument();
    fireEvent.click(types.getByRole('button', { name: 'Progressif' }));
    await types.findByRole('button', { name: 'Progressif', pressed: true });
    expect((await readState()).outbox.at(-1)).toMatchObject({ method: 'PATCH', body: { setScheme: 'progressif' } });
    fireEvent.click(types.getByRole('button', { name: 'Progressif' }));
    await types.findByRole('button', { name: 'Progressif', pressed: false });
    expect((await readState()).outbox.at(-1)).toMatchObject({ method: 'PATCH', body: { setScheme: null } });

    // Après la 1re série : le choix passe en bascule à côté de « Série 2 ».
    fireEvent.click(block.getByRole('button', { name: 'Constant' }));
    fireEvent.click(block.getByRole('button', { name: 'Valider 60 kg × 10' }));
    const bascule = await block.findByRole('button', { name: 'Type de séries : Constant, changer' });
    expect(block.queryByRole('group', { name: 'Tes séries' })).toBeNull();
    fireEvent.click(bascule);
    fireEvent.click(within(block.getByRole('group', { name: 'Tes séries' })).getByRole('button', { name: 'Dégressif' }));
    expect(await block.findByRole('button', { name: 'Type de séries : Dégressif, changer' })).toBeInTheDocument();
  });

  it('progressif : la série suivante est proposée un cran plus haut, préremplie, validée en un geste', async () => {
    const server = fakeServer();
    server.extra['/exercises/7/stats'] = { ...STATS, stepKg: 2.5 };
    const block = within(await startAndAddPecDeck());
    fireEvent.click(await block.findByRole('button', { name: 'Progressif' }));
    await block.findByRole('button', { name: 'Progressif', pressed: true });
    await waitFor(async () => expect((await readState()).active!.exercises[0].previous?.stepKg).toBe(2.5));
    fireEvent.click(await block.findByRole('button', { name: 'Valider 60 kg × 10' }));
    const next = await block.findByRole('button', { name: 'Valider 62,5 kg × 10' });
    expect(block.getByText((_, el) => el?.tagName === 'P' && el.textContent === 'Proposé\u00a0: 62,5 kg × 10, un cran de plus, 2,5\u00a0kg (progressif).')).toBeInTheDocument();
    fireEvent.click(next);
    expect(await block.findByRole('button', { name: 'Valider 65 kg × 10' })).toBeInTheDocument();
    // Rien choisi : on revient à la série d'avant, comme aujourd'hui.
    fireEvent.click(block.getByRole('button', { name: 'Type de séries : Progressif, changer' }));
    fireEvent.click(within(block.getByRole('group', { name: 'Tes séries' })).getByRole('button', { name: 'Progressif' }));
    expect(await block.findByRole('button', { name: 'Valider 62,5 kg × 10' })).toBeInTheDocument();
    expect(block.queryByText(/Proposé/)).toBeNull();
  });

  it('reprend le dernier choix fait sur la machine et le garde pour cette séance', async () => {
    const server = fakeServer();
    server.extra['/exercises/7/stats'] = { ...STATS, setScheme: 'degressif' };
    const block = within(await startAndAddPecDeck());
    expect(await block.findByRole('button', { name: 'Dégressif', pressed: true })).toBeInTheDocument();
    await waitFor(async () => expect((await readState()).outbox.at(-1)).toMatchObject({ method: 'PATCH', body: { setScheme: 'degressif' } }));
  });
});

describe('PR battu pendant la séance', () => {
  it('la case PR du haut montre le nouveau record en doré, et revient si la série est supprimée', async () => {
    fakeServer();
    const block = within(await startAndAddPecDeck());
    await block.findByRole('button', { name: 'Valider 60 kg × 10' });
    fireEvent.change(block.getByLabelText('Poids (kg)'), { target: { value: '75' } });
    fireEvent.change(block.getByLabelText('Répétitions'), { target: { value: '4' } });
    fireEvent.click(block.getByRole('button', { name: 'Valider 75 kg × 4' }));
    await block.findByRole('heading', { name: 'Nouveau PR' });
    // Série suivante : le bandeau doré part, la case PR garde le nouveau record.
    fireEvent.change(block.getByLabelText('Poids (kg)'), { target: { value: '60' } });
    fireEvent.click(block.getByRole('button', { name: 'Valider 60 kg × 4' }));
    const pr = await block.findByRole('heading', { name: 'PR, battu pendant la séance' });
    expect(pr.parentElement).toHaveClass('or');
    expect(pr.parentElement).toHaveTextContent('75 kg × 4');

    fireEvent.click(block.getByRole('button', { name: 'Corriger la série 1, 75 kg × 4' }));
    fireEvent.click(screen.getByRole('button', { name: 'Supprimer la série' }));
    const avant = await block.findByRole('heading', { name: 'PR' });
    expect(avant.parentElement).not.toHaveClass('or');
    expect(avant.parentElement).toHaveTextContent('70 kg × 4');
  });
});

describe('cran de la machine', () => {
  it('inconnu : la phrase renvoie vers la fiche ; deux charges différentes dans la séance suffisent à l’apprendre', async () => {
    fakeServer();
    const block = within(await startAndAddPecDeck());
    fireEvent.click(await block.findByRole('button', { name: 'Progressif' }));
    await block.findByRole('button', { name: 'Progressif', pressed: true });
    fireEvent.click(await block.findByRole('button', { name: 'Valider 60 kg × 10' }));
    expect(await block.findByRole('link', { name: 'Régler le cran sur la fiche' })).toHaveAttribute('href', '/exercices/7');
    expect(block.getByRole('button', { name: 'Valider 60 kg × 10' })).toBeInTheDocument(); // rien n'est bloqué
    fireEvent.change(block.getByLabelText('Poids (kg)'), { target: { value: '62,5' } });
    fireEvent.click(block.getByRole('button', { name: 'Valider 62,5 kg × 10' }));
    // Cran appris : 2,5 kg.
    expect(await block.findByRole('button', { name: 'Valider 65 kg × 10' })).toBeInTheDocument();
    expect(block.queryByRole('link', { name: 'Régler le cran sur la fiche' })).toBeNull();
  });

  it('réglé sur la fiche : il passe avant l’historique', async () => {
    const server = fakeServer();
    server.extra['/exercises/7/stats'] = { ...STATS, stepKg: 5, incrementKg: 1 };
    const block = within(await startAndAddPecDeck());
    fireEvent.click(await block.findByRole('button', { name: 'Progressif' }));
    await block.findByRole('button', { name: 'Progressif', pressed: true });
    await waitFor(async () => expect((await readState()).active!.exercises[0].previous?.incrementKg).toBe(1));
    fireEvent.click(await block.findByRole('button', { name: 'Valider 60 kg × 10' }));
    expect(await block.findByRole('button', { name: 'Valider 61 kg × 10' })).toBeInTheDocument();
  });
});

describe('série à charge dégressive (drop set)', () => {
  it('« Baisser » ajoute un palier à la dernière série, sans compter une série de plus ; corrigé puis annulé', async () => {
    fakeServer();
    const block = within(await startAndAddPecDeck());
    fireEvent.click(await block.findByRole('button', { name: 'Valider 60 kg × 10' }));
    fireEvent.click(await block.findByRole('button', { name: 'Baisser la charge, sans pause' }));

    // 20 % plus bas, arrondi (pas de cran connu) ; répétitions à saisir.
    const sheet = within(screen.getByRole('dialog', { name: 'Puis, sans pause' }));
    expect(sheet.getByLabelText('Poids (kg)')).toHaveValue('48');
    fireEvent.change(sheet.getByLabelText('Répétitions'), { target: { value: '4' } });
    fireEvent.click(sheet.getByRole('button', { name: 'Valider 60 kg × 10 + 48 kg × 4' }));
    expect(await block.findByRole('button', { name: 'Corriger la série 1, 60 kg × 10 + 48 kg × 4, 14 répétitions en tout' })).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    let state = await readState();
    expect(state.outbox.at(-1)).toMatchObject({ method: 'PATCH', body: { drops: [{ weightKg: 48, reps: 4 }] } });
    // La suivante repart du 1er palier, toujours « Série 2 ».
    expect(block.getByRole('heading', { name: 'Série 2' })).toBeInTheDocument();
    expect(block.getByRole('button', { name: 'Valider 60 kg × 10' })).toBeInTheDocument();

    // Correction : la baisse se retire.
    fireEvent.click(block.getByRole('button', { name: /^Corriger la série 1/ }));
    const edit = within(screen.getByRole('dialog', { name: 'Corriger la série 1' }));
    fireEvent.click(edit.getByRole('button', { name: 'Retirer la baisse 1' }));
    fireEvent.click(edit.getByRole('button', { name: 'Enregistrer' }));
    expect(await block.findByRole('button', { name: 'Corriger la série 1, 60 kg × 10' })).toBeInTheDocument();
    state = await readState();
    expect(state.outbox.at(-1)).toMatchObject({ method: 'PATCH', body: { weightKg: 60, reps: 10, drops: [] } });
  });

  it('une baisse plus lourde que le palier d’avant ne se valide pas', async () => {
    fakeServer();
    const block = within(await startAndAddPecDeck());
    fireEvent.click(await block.findByRole('button', { name: 'Valider 60 kg × 10' }));
    fireEvent.click(await block.findByRole('button', { name: 'Baisser la charge, sans pause' }));
    const sheet = within(screen.getByRole('dialog', { name: 'Puis, sans pause' }));
    fireEvent.change(sheet.getByLabelText('Poids (kg)'), { target: { value: '60' } });
    fireEvent.change(sheet.getByLabelText('Répétitions'), { target: { value: '2' } });
    expect(sheet.getByRole('button', { name: 'Valider la baisse' })).toBeDisabled();
    expect(sheet.getByText('La baisse doit être plus légère que le palier d’avant.')).toBeInTheDocument();
  });
});

describe('bilan de séance', () => {
  const MUSCLES = { ...STATS, muscles: { primary: ['chest'], secondary: ['shoulders'] } };

  async function seanceTerminee() {
    const server = fakeServer();
    server.extra['/exercises/7/stats'] = MUSCLES;
    const block = within(await startAndAddPecDeck());
    fireEvent.click(await block.findByRole('button', { name: 'Valider 60 kg × 10' }));
    await waitFor(() => expect(block.getAllByRole('listitem')).toHaveLength(1));
    fireEvent.click(screen.getByRole('button', { name: 'Terminer' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Terminer et enregistrer' }));
    await screen.findByRole('heading', { level: 1, name: 'Séance finie' });
    return server;
  }

  it('après « Terminer », sans réseau : muscles travaillés mis en avant, principal et secondaire distingués, le reste en gris', async () => {
    await seanceTerminee();
    expect(screen.getByRole('img', { name: /Pecs : 1 machine en principal ; Épaules : 1 machine en secondaire\. Le reste n’a pas travaillé/ })).toBeInTheDocument();
    const detail = within(screen.getByRole('region', { name: 'Détail par muscle' }));
    expect(detail.getByText('Pecs')).toBeInTheDocument();
    expect(detail.getByText('1 machine en secondaire')).toBeInTheDocument();
    expect(detail.getByText(/Abdos/)).toBeInTheDocument(); // dans « Pas travaillés »
    // Échelle : chaque teinte a son nombre écrit.
    expect(screen.getByRole('list', { name: /Nombre de machines/ }).textContent).toContain('3,5 et +');
    // Proposition indisponible : pas de complément, rien n'est imposé.
    expect(screen.queryByRole('button', { name: /complément/ })).toBeNull();
  });

  it('terminée sur le téléphone, fin encore en file : jamais reprise depuis le serveur', async () => {
    const server = fakeServer();
    server.extra['/exercises/7/stats'] = MUSCLES;
    const block = within(await startAndAddPecDeck());
    const { id } = (await readState()).active!;
    // Le serveur n'a pas encore reçu la fin : il la croit ouverte.
    server.extra[`/workouts/${id}`] = { id, startedAt: new Date().toISOString(), finishedAt: null, note: null, exercises: [] };
    fireEvent.click(await block.findByRole('button', { name: 'Valider 60 kg × 10' }));
    fireEvent.click(screen.getByRole('button', { name: 'Terminer' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Terminer et enregistrer' }));
    await screen.findByRole('heading', { level: 1, name: 'Séance finie' });
    await new Promise((r) => setTimeout(r, 50));
    expect((await readState()).active).toBeNull();
  });

  it('« Garder » range la séance dans Mes séances, un second appui la retire', async () => {
    await seanceTerminee();
    fireEvent.click(screen.getByRole('button', { name: 'Garder', pressed: false }));
    await screen.findByRole('button', { name: 'Gardée', pressed: true });
    expect((await readState()).outbox.at(-1)).toMatchObject({ method: 'POST', path: '/saved-workouts', body: { exerciseIds: [7] } });
    fireEvent.click(screen.getByRole('button', { name: 'Gardée' }));
    await screen.findByRole('button', { name: 'Garder', pressed: false });
    expect((await readState()).outbox.at(-1)).toMatchObject({ method: 'DELETE' });
  });

  it('complément discret pour le groupe oublié : rien ne s’ouvre seul, deux machines en un geste', async () => {
    const server = fakeServer();
    server.extra['/exercises/7/stats'] = MUSCLES;
    const block = within(await startAndAddPecDeck());
    // Proposition disponible seulement après le départ (l'accueil reste sur la séance libre).
    server.extra['/workouts/suggestion'] = {
      status: 'suggested',
      split: { slug: 'pull', name: 'Dos / biceps', muscles: ['lats', 'biceps'] },
      reason: 'Dos / biceps : pas travaillé depuis 6 jours.',
      allRecent: false,
      restHours: 48,
      exercises: [
        { id: 7, name: 'Pec deck (butterfly)', kind: 'weighted', alreadyDone: true, last: { weightKg: 50, reps: 10 } },
        { id: 8, name: 'Tirage vertical', kind: 'weighted', alreadyDone: false, last: null },
        { id: 9, name: 'Curl', kind: 'weighted', alreadyDone: false, last: null },
      ],
      splits: [],
    };
    fireEvent.click(await block.findByRole('button', { name: 'Valider 60 kg × 10' }));
    fireEvent.click(screen.getByRole('button', { name: 'Terminer' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Terminer et enregistrer' }));
    const lien = await screen.findByRole('button', { name: 'Un complément pour dos / biceps\u00a0?' });
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(lien);
    const feuille = within(screen.getByRole('dialog'));
    expect(feuille.getByText('Tirage vertical')).toBeInTheDocument();
    expect(feuille.queryByText('Curl')).toBeNull();
    fireEvent.click(feuille.getByRole('button', { name: 'Commencer avec ces 2 machines' }));
    await waitFor(async () => expect((await readState()).active?.exercises.map((e) => e.name)).toEqual(['Pec deck (butterfly)', 'Tirage vertical']));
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
    fireEvent.click(screen.getByRole('link', { name: 'Mettre la séance en pause' }));
    fireEvent.click(await screen.findByRole('link', { name: 'Profil' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Se déconnecter' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('2 modifications de séance pas encore envoyées');
    fireEvent.click(screen.getByRole('button', { name: 'Se déconnecter quand même' }));
    await screen.findByRole('heading', { level: 1, name: /connexion$/ });
    expect(await readState()).toEqual({ owner: null, active: null, outbox: [], blocked: null });
    expect(localStorage.getItem('sport-suivi:me')).toBeNull();
  });

  it('efface les données locales d’un autre compte sans jamais les envoyer', async () => {
    const server = fakeServer();
    server.network = 'up';
    await transact(() => ({
      owner: 'quelqu-un-d-autre',
      active: { id: 'a', startedAt: '2026-12-20T10:00:00.000Z', exercises: [] },
      outbox: [{ id: 'op', method: 'POST', path: '/workouts', body: { id: 'a' } }],
      blocked: null,
    }));
    renderAt('/');
    await screen.findByRole('button', { name: 'Commencer une séance' });
    await waitFor(async () => expect((await readState()).owner).toBe(ME.id));
    expect((await readState()).outbox).toEqual([]);
    expect(server.received).toEqual([]);
  });

});

/** Séance hors ligne terminée : 5 envois en attente (séance, exercice, 2 séries, fin). */
async function offlineWorkoutWithTwoSets() {
  const block = within(await startAndAddPecDeck());
  fireEvent.click(await block.findByRole('button', { name: 'Valider 60 kg × 10' }));
  await waitFor(() => expect(block.getAllByRole('listitem')).toHaveLength(1));
  fireEvent.click(block.getByRole('button', { name: 'Valider 60 kg × 10' }));
  await waitFor(() => expect(block.getAllByRole('listitem')).toHaveLength(2));
  await finish();
  await waitFor(() => expect(pendingText()).toContain('5 modifications en attente d’envoi'));
}

describe('refus et pannes du serveur', () => {
  it('un refus arrête la file et garde tout ; « Réessayer » renvoie la même requête', async () => {
    const server = fakeServer();
    await offlineWorkoutWithTwoSets();
    const before = await readState();

    server.network = 'up';
    server.nextWrites.push(json(409, { error: 'Identifiant déjà utilisé' }));
    await flush();
    expect(await screen.findByRole('alert')).toHaveTextContent('Envoi arrêté. 5 modifications sont sur le téléphone. Le serveur a refusé : Identifiant déjà utilisé.');
    // Rien n'est parti après le refus, rien n'est supprimé, et la file ne repart pas seule.
    await flush();
    expect(server.received).toEqual([]);
    expect((await readState()).outbox).toEqual(before.outbox);

    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }));
    await waitFor(() => expect(server.received).toHaveLength(5));
    expect(server.received[0]).toMatchObject({ method: 'POST', path: '/workouts' });
    expect(screen.queryByRole('alert')).toBeNull();
    expect((await readState()).outbox).toEqual([]);
  });

  it.each([
    ['403 HTML (Cloudflare)', html(403)],
    ['404 HTML (Nginx)', html(404)],
    ['502 HTML', html(502)],
    ['200 qui n’est pas du JSON', new Response('ok', { status: 200, headers: { 'Content-Type': 'text/plain' } })],
  ])('%s : panne passagère, rejouée, jamais comptée comme envoyée', async (_label, reply) => {
    const server = fakeServer();
    await offlineWorkoutWithTwoSets();
    server.network = 'up';
    server.nextWrites.push(reply);
    await flush();
    const state = await readState();
    expect(state.blocked).toBeNull();
    expect(state.outbox).toHaveLength(5);

    await flush();
    await waitFor(() => expect(server.received).toHaveLength(5));
    expect(server.received[0]).toMatchObject({ method: 'POST', path: '/workouts' });
  });

  it('deux appuis à moins de 500 ms comptent une série (rebond), au-delà chacun compte', async () => {
    fakeServer();
    const block = within(await startAndAddPecDeck());
    let now = Date.now();
    vi.mocked(Date.now).mockImplementation(() => now);
    const validate = () => fireEvent.click(block.getByRole('button', { name: 'Valider 60 kg × 10' }));
    await block.findByRole('button', { name: 'Valider 60 kg × 10' });

    validate();
    // La ligne est là dès le premier appui ; le bouton du formulaire remonté reste actif.
    await waitFor(() => expect(block.getAllByRole('listitem')).toHaveLength(1));
    expect(block.getByRole('button', { name: 'Valider 60 kg × 10' })).toBeEnabled();
    now += 499;
    validate();
    now += 1; // 500 ms après la première série : compte
    validate();
    await waitFor(() => expect(block.getAllByRole('listitem')).toHaveLength(2));
    now += 600;
    validate();
    await waitFor(() => expect(block.getAllByRole('listitem')).toHaveLength(3));

    const { active, outbox } = await readState();
    expect(active!.exercises[0].sets).toHaveLength(3);
    const ids = outbox.filter((op) => op.path.endsWith('/sets')).map((op) => (op.body as { id: string }).id);
    expect(new Set(ids).size).toBe(3);
    expect(block.getAllByRole('button', { name: /^Corriger la série/ })[2]).toHaveClass('serie-neuve');
  });

  it('une écriture refusée par le téléphone est signalée et la série peut être revalidée', async () => {
    fakeServer();
    const block = within(await startAndAddPecDeck());
    const validate = await block.findByRole('button', { name: 'Valider 60 kg × 10' });
    // Stockage du téléphone plein au moment d'écrire la série.
    const put = IDBObjectStore.prototype.put;
    const refuse = vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(function (this: IDBObjectStore, value, key) {
      const ops = (value as { outbox?: { path: string }[] }).outbox ?? [];
      if (ops.some((op) => op.path.endsWith('/sets'))) throw new DOMException('Quota dépassé', 'QuotaExceededError');
      return put.call(this, value, key);
    });
    vi.mocked(Date.now).mockReturnValue(Date.now()); // horloge figée : même instant pour les deux appuis
    fireEvent.click(validate);
    expect(await block.findByRole('alert')).toHaveTextContent('Série non enregistrée');
    expect((await readState()).active!.exercises[0].sets).toHaveLength(0);

    // Revalider tout de suite (même instant) : l'échec n'est pas compté comme une série.
    refuse.mockRestore();
    fireEvent.click(validate);
    await waitFor(() => expect(block.getAllByRole('listitem')).toHaveLength(1));
    expect(block.queryByRole('alert')).toBeNull();
  });
});

describe('séance restée ouverte sur le serveur', () => {
  const OPEN = '11111111-1111-4111-8111-111111111111';
  const openWorkout = {
    id: OPEN,
    startedAt: '2026-12-21T18:00:00.000Z',
    finishedAt: null,
    note: null,
    exercises: [{ id: '22222222-2222-4222-8222-222222222222', exerciseId: 7, position: 1, name: 'Pec deck (butterfly)', kind: 'weighted', sets: [{ id: '33333333-3333-4333-8333-333333333333', position: 1, weightKg: 55, reps: 12, isWarmup: false, isValidated: true }] }],
  };

  it('l’accueil propose de la reprendre et la reprend avec ses séries', async () => {
    const server = fakeServer();
    server.network = 'up';
    server.extra['/workouts?active=true&limit=1'] = { items: [{ id: OPEN, startedAt: openWorkout.startedAt }], total: 1 };
    server.extra[`/workouts/${OPEN}`] = openWorkout;
    renderAt('/');
    await screen.findByRole('heading', { level: 1, name: 'Proposition indisponible' });
    fireEvent.click(await screen.findByRole('link', { name: 'Reprendre cette séance' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Pec deck (butterfly)' })).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Corriger la série 1, 55 kg × 12' })).toBeInTheDocument();
    expect((await readState()).active?.id).toBe(OPEN);
  });

  it('commencer une nouvelle séance reste possible : le serveur clôt l’ancienne, rien n’est perdu', async () => {
    const server = fakeServer();
    server.network = 'up';
    server.extra['/workouts?active=true&limit=1'] = { items: [{ id: OPEN, startedAt: openWorkout.startedAt }], total: 1 };
    await startAndAddPecDeck('Commencer une nouvelle séance');
    await waitFor(() => expect(server.received.map((r) => r.method)).toEqual(['POST', 'POST']));
    expect((await readState()).blocked).toBeNull();
  });
});
