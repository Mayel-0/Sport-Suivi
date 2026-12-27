import { REBOND_MS } from '../workout/SetForm';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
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

/** Accueil → « Noter ma séance » → Pec deck : l'écran « la machine ». */
/** Routeur du dernier rendu : les tests du retour du téléphone s'en servent. */
let routeur: ReturnType<typeof renderAt>;
async function ajouterPecDeck() {
  routeur = renderAt('/');
  const start = await screen.findByRole('button', { name: /^Noter ma séance/ });
  await waitFor(() => expect(start.closest('[inert]')).toBeNull()); // données locales lues
  fireEvent.click(start);
  await screen.findByRole('heading', { level: 1, name: 'Première machine' });
  fireEvent.change(screen.getByLabelText('Chercher'), { target: { value: 'pec' } });
  fireEvent.click(await screen.findByRole('button', { name: 'Ajouter Pec deck (butterfly)' }));
  await screen.findByRole('region', { name: 'Pec deck (butterfly)' });
}

/** Écran « la série » de Pec deck, dernière fois arrivée. */
async function seance() {
  await ajouterPecDeck();
  await screen.findByText('60 kg × 10'); // dernière fois
  fireEvent.click(screen.getByRole('button', { name: 'C’est parti' }));
  return screen;
}
/** Du repos à la série suivante. */
const serieSuivante = () => fireEvent.click(screen.getByRole('button', { name: /^Série \d+$/ }));
/** De n'importe où à l'écran « la machine » (type de séries, repères). */
const machine = async () => {
  fireEvent.click(screen.getByRole('button', { name: /^Machine 1 sur/ }));
  fireEvent.click(within(await screen.findByRole('list', { name: 'Machines de la séance' })).getByRole('button', { name: /^Pec deck/ }));
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
};
const seriesFaites = () => within(screen.getByRole('region', { name: 'Séries faites' })).getAllByRole('listitem');

/** Bilan affiché, et passé le délai où un double appui est ignoré à l'arrivée d'un écran. */
async function bilanArrive() {
  await screen.findByRole('heading', { level: 1, name: 'Séance finie' });
  await new Promise((r) => setTimeout(r, REBOND_MS + 20));
}

/** Terminer puis enregistrer, depuis la feuille de fin, puis fermer le bilan (retour à l'accueil). */
async function finish() {
  fireEvent.click(screen.getByRole('button', { name: 'Terminer' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Terminer et enregistrer' }));
  await bilanArrive();
  fireEvent.click(screen.getByRole('button', { name: 'Fermer le bilan' }));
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
    const block = await seance();

    const reperes = within(await block.findByRole('region', { name: 'Repères' }));
    expect(await reperes.findByText('60 kg × 10')).toBeInTheDocument();
    expect(reperes.getByText('70 kg × 4')).toBeInTheDocument();
    expect(block.getByText('60 kg × 10', { selector: 'b' })).toBeInTheDocument(); // série 1 la dernière fois

    // Prérempli avec la première série de la dernière fois.
    fireEvent.click(block.getByRole('button', { name: 'Valider 60 kg × 10' }));
    await waitFor(() => expect(seriesFaites()).toHaveLength(1));
    expect(block.getByRole('timer', { name: 'Repos' })).toBeInTheDocument();
    // Puis avec la série qu'on vient de faire : un seul geste pour la refaire.
    serieSuivante();
    fireEvent.click(block.getByRole('button', { name: 'Valider 60 kg × 10' }));
    await waitFor(() => expect(seriesFaites()).toHaveLength(2));

    serieSuivante();
    fireEvent.change(block.getByLabelText('Poids (kg)'), { target: { value: '72,5' } });
    fireEvent.change(block.getByLabelText('Répétitions'), { target: { value: '4' } });
    fireEvent.click(block.getByRole('button', { name: 'Valider 72,5 kg × 4' }));
    expect(await block.findByText('Nouveau PR : 72,5 kg × 4')).toBeInTheDocument();
    expect(block.getAllByText(/Nouveau PR/)).toHaveLength(2); // le bloc record + l'annonce
    expect(block.getByText('Avant : 70 kg × 4, le 18 déc.')).toBeInTheDocument();
    expect(block.getByRole('button', { name: 'Corriger la série 3, 72,5 kg × 4' })).toHaveTextContent('PR');
  });

  it('fin de liste : « Ajouter une machine » et « Terminer » à la place de « Machine suivante »', async () => {
    fakeServer();
    const block = await seance();
    fireEvent.click(await block.findByRole('button', { name: 'Valider 60 kg × 10' }));
    await waitFor(() => expect(seriesFaites()).toHaveLength(1));
    expect(block.queryByRole('button', { name: /Machine suivante/ })).toBeNull();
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
    const block = await seance();
    fireEvent.click(await block.findByRole('button', { name: 'Valider 60 kg × 10' }));
    await waitFor(() => expect(seriesFaites()).toHaveLength(1));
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
    const block = await seance();
    fireEvent.click(await block.findByRole('button', { name: 'Valider 60 kg × 10' }));
    await waitFor(() => expect(seriesFaites()).toHaveLength(1));
    serieSuivante();
    fireEvent.click(block.getByRole('button', { name: 'Valider 60 kg × 10' }));
    await waitFor(() => expect(seriesFaites()).toHaveLength(2));
    await finish();

    await screen.findByRole('button', { name: /^Noter ma séance/ });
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
    const block = await seance();
    fireEvent.click(await block.findByRole('button', { name: 'Valider 60 kg × 10' }));
    await waitFor(() => expect(seriesFaites()).toHaveLength(1));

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
    const block = await seance();
    fireEvent.click(await block.findByRole('button', { name: 'Valider 60 kg × 10' }));
    fireEvent.click(await block.findByRole('button', { name: 'Corriger la série 1, 60 kg × 10' }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Supprimer la série' }));
    await waitFor(() => expect(block.queryByRole('region', { name: 'Séries faites' })).toBeNull());

    fireEvent.click(screen.getByRole('button', { name: 'Annuler' }));
    await waitFor(() => expect(seriesFaites()).toHaveLength(1));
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
    const block = await seance();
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

describe('liste des machines de la séance', () => {
  const DEUX = [
    { id: 'aaaaaaaa-0000-4000-8000-000000000001', exerciseId: 7, name: 'Pec deck (butterfly)', kind: 'weighted' as const, sets: [] },
    { id: 'aaaaaaaa-0000-4000-8000-000000000002', exerciseId: 8, name: 'Dips', kind: 'bodyweight' as const, sets: [] },
  ];
  it('machine prise : aller à une autre, puis retirer celle-ci en deux gestes', async () => {
    fakeServer();
    await transact((s) => ({ ...s, owner: ME.id, active: { id: 'w1', startedAt: '2026-12-27T10:00:00.000Z', title: 'Pecs', exercises: DEUX } }));
    renderAt('/seance/w1');
    fireEvent.click(await screen.findByRole('button', { name: 'Machine 1 sur 2, voir la liste' }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Dips' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Dips' })).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).toBeNull();

    // La machine sautée reste proposée ensuite.
    expect(screen.getByRole('button', { name: 'Passer à Pec deck (butterfly)' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Machine 2 sur 2, voir la liste' }));
    fireEvent.click(screen.getByRole('button', { name: 'Retirer Dips' }));
    fireEvent.click(screen.getByRole('button', { name: 'Retirer la machine' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Pec deck (butterfly)' })).toBeInTheDocument();
    const { active, outbox } = await readState();
    expect(active!.exercises.map((e) => e.name)).toEqual(['Pec deck (butterfly)']);
    expect(outbox.at(-1)).toMatchObject({ method: 'DELETE', path: `/workout-exercises/${DEUX[1].id}` });
  });
});

describe('type de séries', () => {
  it('facultatif : se choisit sur l’écran de la machine, se retire en touchant à nouveau, se change ensuite', async () => {
    fakeServer();
    await ajouterPecDeck();
    const types = () => within(screen.getByRole('group', { name: 'Tes séries' }));
    fireEvent.click(types().getByRole('button', { name: 'Progressif', pressed: false }));
    await types().findByRole('button', { name: 'Progressif', pressed: true });
    expect((await readState()).outbox.at(-1)).toMatchObject({ method: 'PATCH', body: { setScheme: 'progressif' } });
    fireEvent.click(types().getByRole('button', { name: 'Progressif' }));
    await types().findByRole('button', { name: 'Progressif', pressed: false });
    expect((await readState()).outbox.at(-1)).toMatchObject({ method: 'PATCH', body: { setScheme: null } });

    // La saisie n'en parle plus ; la liste des machines ramène à ce choix.
    fireEvent.click(screen.getByRole('button', { name: 'C’est parti' }));
    expect(screen.queryByRole('group', { name: 'Tes séries' })).toBeNull();
    fireEvent.click(await screen.findByRole('button', { name: 'Valider 60 kg × 10' }));
    await waitFor(() => expect(seriesFaites()).toHaveLength(1));
    await machine();
    fireEvent.click(types().getByRole('button', { name: 'Dégressif' }));
    expect(await types().findByRole('button', { name: 'Dégressif', pressed: true })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Continuer' })).toBeInTheDocument();
  });

  it('progressif : la série suivante est proposée un cran plus haut, préremplie, validée en un geste', async () => {
    const server = fakeServer();
    server.extra['/exercises/7/stats'] = { ...STATS, stepKg: 2.5 };
    await ajouterPecDeck();
    const block = screen;
    fireEvent.click(await block.findByRole('button', { name: 'Progressif' }));
    await block.findByRole('button', { name: 'Progressif', pressed: true });
    await waitFor(async () => expect((await readState()).active!.exercises[0].previous?.stepKg).toBe(2.5));
    fireEvent.click(block.getByRole('button', { name: 'C’est parti' }));
    fireEvent.click(await block.findByRole('button', { name: 'Valider 60 kg × 10' }));
    await waitFor(() => expect(seriesFaites()).toHaveLength(1));
    serieSuivante();
    const next = await block.findByRole('button', { name: 'Valider 62,5 kg × 10' });
    expect(block.getByText((_, el) => el?.tagName === 'P' && el.textContent === 'Proposé\u00a0: 62,5 kg × 10, un cran de plus, 2,5\u00a0kg (progressif).')).toBeInTheDocument();
    fireEvent.click(next);
    await waitFor(() => expect(seriesFaites()).toHaveLength(2));
    serieSuivante();
    expect(await block.findByRole('button', { name: 'Valider 65 kg × 10' })).toBeInTheDocument();
    // Rien choisi : on revient à la série d'avant.
    await machine();
    fireEvent.click(block.getByRole('button', { name: 'Progressif' }));
    await block.findByRole('button', { name: 'Progressif', pressed: false });
    fireEvent.click(block.getByRole('button', { name: 'Continuer' }));
    expect(await block.findByRole('button', { name: 'Valider 62,5 kg × 10' })).toBeInTheDocument();
    expect(block.queryByText(/Proposé/)).toBeNull();
  });

  it('reprend le dernier choix fait sur la machine et le garde pour cette séance', async () => {
    const server = fakeServer();
    server.extra['/exercises/7/stats'] = { ...STATS, setScheme: 'degressif' };
    await ajouterPecDeck();
    expect(await screen.findByRole('button', { name: 'Dégressif', pressed: true })).toBeInTheDocument();
    await waitFor(async () => expect((await readState()).outbox.at(-1)).toMatchObject({ method: 'PATCH', body: { setScheme: 'degressif' } }));
  });
});

describe('PR battu pendant la séance', () => {
  it('la case PR du haut montre le nouveau record en doré, et revient si la série est supprimée', async () => {
    fakeServer();
    const block = await seance();
    await block.findByRole('button', { name: 'Valider 60 kg × 10' });
    fireEvent.change(block.getByLabelText('Poids (kg)'), { target: { value: '75' } });
    fireEvent.change(block.getByLabelText('Répétitions'), { target: { value: '4' } });
    fireEvent.click(block.getByRole('button', { name: 'Valider 75 kg × 4' }));
    await block.findByRole('heading', { name: 'Nouveau PR' });
    // Série suivante : le bandeau doré part, la case PR garde le nouveau record.
    serieSuivante();
    expect((await block.findByRole('heading', { name: 'PR, battu pendant la séance' })).parentElement).toHaveTextContent('75 kg × 4');
    fireEvent.change(block.getByLabelText('Poids (kg)'), { target: { value: '60' } });
    fireEvent.click(block.getByRole('button', { name: 'Valider 60 kg × 4' }));
    await waitFor(() => expect(seriesFaites()).toHaveLength(2));
    serieSuivante();
    const pr = await block.findByRole('heading', { name: 'PR, battu pendant la séance' });
    expect(pr.parentElement).toHaveClass('or');
    fireEvent.click(block.getByRole('button', { name: 'Revenir' })); // au repos, avec les séries faites

    fireEvent.click(block.getByRole('button', { name: 'Corriger la série 1, 75 kg × 4' }));
    fireEvent.click(screen.getByRole('button', { name: 'Supprimer la série' }));
    await waitFor(() => expect(seriesFaites()).toHaveLength(1));
    serieSuivante();
    const avant = await block.findByRole('heading', { name: 'PR' });
    expect(avant.parentElement).not.toHaveClass('or');
    expect(avant.parentElement).toHaveTextContent('70 kg × 4');
  });
});

describe('cran de la machine', () => {
  it('inconnu : la phrase renvoie vers la fiche ; deux charges différentes dans la séance suffisent à l’apprendre', async () => {
    fakeServer();
    await ajouterPecDeck();
    const block = screen;
    fireEvent.click(await block.findByRole('button', { name: 'Progressif' }));
    await block.findByRole('button', { name: 'Progressif', pressed: true });
    fireEvent.click(block.getByRole('button', { name: 'C’est parti' }));
    fireEvent.click(await block.findByRole('button', { name: 'Valider 60 kg × 10' }));
    await waitFor(() => expect(seriesFaites()).toHaveLength(1));
    serieSuivante();
    expect(await block.findByRole('link', { name: 'Régler le cran sur la fiche' })).toHaveAttribute('href', '/exercices/7');
    expect(block.getByRole('button', { name: 'Valider 60 kg × 10' })).toBeInTheDocument(); // rien n'est bloqué
    fireEvent.change(block.getByLabelText('Poids (kg)'), { target: { value: '62,5' } });
    fireEvent.click(block.getByRole('button', { name: 'Valider 62,5 kg × 10' }));
    // Cran appris : 2,5 kg.
    await waitFor(() => expect(seriesFaites()).toHaveLength(2));
    serieSuivante();
    expect(await block.findByRole('button', { name: 'Valider 65 kg × 10' })).toBeInTheDocument();
    expect(block.queryByRole('link', { name: 'Régler le cran sur la fiche' })).toBeNull();
  });

  it('réglé sur la fiche : il passe avant l’historique', async () => {
    const server = fakeServer();
    server.extra['/exercises/7/stats'] = { ...STATS, stepKg: 5, incrementKg: 1 };
    await ajouterPecDeck();
    const block = screen;
    fireEvent.click(await block.findByRole('button', { name: 'Progressif' }));
    await block.findByRole('button', { name: 'Progressif', pressed: true });
    await waitFor(async () => expect((await readState()).active!.exercises[0].previous?.incrementKg).toBe(1));
    fireEvent.click(block.getByRole('button', { name: 'C’est parti' }));
    fireEvent.click(await block.findByRole('button', { name: 'Valider 60 kg × 10' }));
    await waitFor(() => expect(seriesFaites()).toHaveLength(1));
    serieSuivante();
    expect(await block.findByRole('button', { name: 'Valider 61 kg × 10' })).toBeInTheDocument();
  });
});

describe('série à charge dégressive (drop set)', () => {
  it('« Baisser » ajoute un palier à la dernière série, sans compter une série de plus ; corrigé puis annulé', async () => {
    fakeServer();
    const block = await seance();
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
    serieSuivante();
    expect(block.getByRole('heading', { name: 'Série 2' })).toBeInTheDocument();
    expect(block.getByRole('button', { name: 'Valider 60 kg × 10' })).toBeInTheDocument();
    fireEvent.click(block.getByRole('button', { name: 'Revenir' }));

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
    const block = await seance();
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
    const block = await seance();
    fireEvent.click(await block.findByRole('button', { name: 'Valider 60 kg × 10' }));
    await waitFor(() => expect(seriesFaites()).toHaveLength(1));
    fireEvent.click(screen.getByRole('button', { name: 'Terminer' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Terminer et enregistrer' }));
    await bilanArrive();
    return server;
  }

  it('après « Terminer », sans réseau : muscles travaillés mis en avant, principal et secondaire distingués, le reste en gris', async () => {
    await seanceTerminee();
    fireEvent.click(screen.getByRole('button', { name: 'Voir les muscles' }));
    expect(screen.getByRole('img', { name: /Pecs : 1 machine en principal ; Épaules : 1 machine en secondaire\. Le reste n’a pas travaillé/ })).toBeInTheDocument();
    fireEvent.click(screen.getByText('Détail par muscle'));
    const detail = within(screen.getByRole('list', { name: 'Détail par muscle' }));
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
    const block = await seance();
    const { id } = (await readState()).active!;
    // Le serveur n'a pas encore reçu la fin : il la croit ouverte.
    server.extra[`/workouts/${id}`] = { id, startedAt: new Date().toISOString(), finishedAt: null, note: null, exercises: [] };
    fireEvent.click(await block.findByRole('button', { name: 'Valider 60 kg × 10' }));
    fireEvent.click(screen.getByRole('button', { name: 'Terminer' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Terminer et enregistrer' }));
    await bilanArrive();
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
    const block = await seance();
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
    await screen.findByRole('button', { name: 'Série 2' }); // l'écran de repos est là : le retour de la saisie est passé
    fireEvent.click(screen.getByRole('button', { name: 'Terminer' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Terminer et enregistrer' }));
    await bilanArrive();
    fireEvent.click(screen.getByRole('button', { name: 'Voir les muscles' }));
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
    expect(await screen.findByRole('button', { name: /^Noter ma séance/ })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/');
  });

  it('prévient avant la déconnexion s’il reste des envois, puis efface tout', async () => {
    fakeServer();
    await ajouterPecDeck();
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
    await screen.findByRole('button', { name: /^Noter ma séance/ });
    await waitFor(async () => expect((await readState()).owner).toBe(ME.id));
    expect((await readState()).outbox).toEqual([]);
    expect(server.received).toEqual([]);
  });

});

/** Séance hors ligne terminée : 5 envois en attente (séance, exercice, 2 séries, fin). */
async function offlineWorkoutWithTwoSets() {
  const block = await seance();
  fireEvent.click(await block.findByRole('button', { name: 'Valider 60 kg × 10' }));
  await waitFor(() => expect(seriesFaites()).toHaveLength(1));
  serieSuivante();
  fireEvent.click(block.getByRole('button', { name: 'Valider 60 kg × 10' }));
  await waitFor(() => expect(seriesFaites()).toHaveLength(2));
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

  it('double appui sur « Valider » : une seule série, et l’écran qui arrive ne prend pas le second appui', async () => {
    fakeServer();
    const block = await seance();
    const valider = await block.findByRole('button', { name: 'Valider 60 kg × 10' });
    let now = Date.now();
    vi.mocked(Date.now).mockImplementation(() => now);
    now += 1000;
    fireEvent.click(valider);
    fireEvent.click(valider); // rebond, avant même le changement d'écran
    await waitFor(() => expect(seriesFaites()).toHaveLength(1));
    now += 499;
    serieSuivante(); // même endroit que « Valider » : ignoré
    expect(block.getByRole('timer', { name: 'Repos' })).toBeInTheDocument();
    now += 1;
    serieSuivante();
    expect(block.getByRole('heading', { name: 'Série 2' })).toBeInTheDocument();
    now += 499;
    fireEvent.click(block.getByRole('button', { name: 'Valider 60 kg × 10' })); // « Valider » arrive au même endroit : ignoré
    now += 1;
    expect((await readState()).active!.exercises[0].sets).toHaveLength(1);
    fireEvent.click(block.getByRole('button', { name: 'Valider 60 kg × 10' }));
    await waitFor(() => expect(seriesFaites()).toHaveLength(2));
    expect(block.getAllByRole('button', { name: /^Corriger la série/ })[1]).toHaveClass('serie-neuve');
  });

  it('une écriture refusée par le téléphone est signalée et la série peut être revalidée', async () => {
    fakeServer();
    const block = await seance();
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
    await waitFor(() => expect(seriesFaites()).toHaveLength(1));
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
    fireEvent.click(await screen.findByRole('link', { name: /^Reprendre ma séance/ }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Pec deck (butterfly)' })).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Corriger la série 1, 55 kg × 12' })).toBeInTheDocument();
    expect((await readState()).active?.id).toBe(OPEN);
  });

  it('commencer une nouvelle séance reste possible : le serveur clôt l’ancienne, rien n’est perdu', async () => {
    const server = fakeServer();
    server.network = 'up';
    server.extra['/workouts?active=true&limit=1'] = { items: [{ id: OPEN, startedAt: openWorkout.startedAt }], total: 1 };
    await ajouterPecDeck();
    await waitFor(() => expect(server.received.map((r) => r.method)).toEqual(['POST', 'POST']));
    expect((await readState()).blocked).toBeNull();
  });
});

describe('retour du téléphone pendant la séance', () => {
  const surLaSeance = () => expect(routeur.state.location.pathname).toMatch(/^\/seance\/[^/]+$/);

  it('sur la saisie, le retour revient à la machine sans quitter la séance, et le focus repart du nom de la machine', async () => {
    fakeServer();
    const block = await seance();
    await block.findByRole('button', { name: 'Valider 60 kg × 10' });
    // Bouton du téléphone ou glissement iPhone (le routeur de test n'émet pas popstate : on le fait à sa place).
    await act(async () => {
      window.dispatchEvent(new PopStateEvent('popstate'));
      await routeur.navigate(-1);
    });
    expect(await screen.findByRole('button', { name: 'C’est parti' })).toBeInTheDocument();
    surLaSeance();
    expect(screen.getByRole('heading', { level: 1, name: 'Pec deck (butterfly)' })).toHaveFocus();
    expect(screen.getByRole('region', { name: 'Pec deck (butterfly)' })).toHaveClass('phase--fixe'); // le navigateur a déjà animé

    fireEvent.click(screen.getByRole('button', { name: 'C’est parti' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Valider 60 kg × 10' }));
    await waitFor(() => expect(seriesFaites()).toHaveLength(1));
    expect(screen.getByRole('timer', { name: 'Repos' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Pec deck (butterfly)' })).toHaveFocus();
    surLaSeance();
  });

  it('retour pressé pendant l’écriture de la série : la série est gardée, une seule fois, et on reste dans la séance', async () => {
    fakeServer();
    const block = await seance();
    fireEvent.click(await block.findByRole('button', { name: 'Valider 60 kg × 10' }));
    await act(() => routeur.navigate(-1)); // avant la fin de l'écriture
    await waitFor(() => expect(seriesFaites()).toHaveLength(1));
    surLaSeance();
    expect((await readState()).active!.exercises[0].sets).toHaveLength(1);
  });

  it('bilan : le retour du téléphone sur « Muscles travaillés » revient au résumé', async () => {
    fakeServer();
    const block = await seance();
    fireEvent.click(await block.findByRole('button', { name: 'Valider 60 kg × 10' }));
    await waitFor(() => expect(seriesFaites()).toHaveLength(1));
    fireEvent.click(screen.getByRole('button', { name: 'Terminer' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Terminer et enregistrer' }));
    await bilanArrive();
    fireEvent.click(screen.getByRole('button', { name: 'Voir les muscles' }));
    await screen.findByRole('heading', { level: 1, name: 'Muscles travaillés' });
    await act(() => routeur.navigate(-1));
    expect(await screen.findByRole('heading', { level: 1, name: 'Séance finie' })).toBeInTheDocument();
  });
});
