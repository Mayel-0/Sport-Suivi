import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { finLancement } from '../lancement';
import { ME, renderAt } from '../test-utils';
import { readState, transact } from '../workout/store';

// Ouverture avec le compte gardé sur le téléphone : rien n'attend le serveur ; la session est vérifiée
// derrière. Un 401 renvoie à la connexion sans rien perdre de la séance ni de la file d'envoi.

const AUTRE = { ...ME, id: 'u2', email: 'autre@test.fr' };
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const jamais = () => new Promise<Response>(() => undefined);

interface Faux {
  me: () => Promise<Response>;
  login?: Response;
  /** Session refusée : les écritures reçoivent 401, comme sur le vrai serveur. */
  refuse?: boolean;
  /** Requêtes reçues (méthode et chemin). */
  recues: string[];
  ecritures: string[];
}
function serveur(faux: Omit<Faux, 'recues' | 'ecritures'>, autres: (chemin: string) => Promise<Response> | Response | undefined = () => undefined) {
  const etat: Faux = { ...faux, recues: [], ecritures: [] };
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const methode = init?.method ?? 'GET';
      const chemin = url.replace(/^\/api/, '');
      etat.recues.push(`${methode} ${chemin}`);
      if (chemin === '/me') return etat.me();
      if (chemin === '/auth/login') return etat.login ?? json(401, { error: 'Email ou mot de passe incorrect' });
      if (methode !== 'GET') {
        if (etat.refuse) return json(401, { error: 'Non connecté' });
        etat.ecritures.push(`${methode} ${chemin}`);
        return json(201, {});
      }
      return (await autres(chemin)) ?? jamais();
    }),
  );
  return etat;
}
const garderCompte = (me = ME) => localStorage.setItem('sport-suivi:me', JSON.stringify(me));
function seConnecter(email = ME.email) {
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: email } });
  fireEvent.change(screen.getByLabelText('Mot de passe'), { target: { value: 'secret-de-test' } });
  fireEvent.click(screen.getByRole('button', { name: 'Se connecter' }));
}
/** Séance en cours sur le téléphone, avec sa création encore en file d'envoi. */
async function seanceEnFile(owner = ME.id) {
  await transact(() => ({
    owner,
    active: { id: 'w1', startedAt: '2026-12-27T10:00:00.000Z', exercises: [] },
    outbox: [{ id: 'op1', method: 'POST', path: '/workouts', body: { id: 'w1', startedAt: '2026-12-27T10:00:00.000Z' } }],
    blocked: null,
  }));
}

afterEach(() => vi.unstubAllGlobals());

describe('ouverture avec le compte gardé', () => {
  // En premier : le lancement ne se retire qu'une fois par chargement du module.
  it('aucun compte gardé : la connexion s’affiche sans attendre la réponse du serveur', async () => {
    document.body.insertAdjacentHTML('beforeend', '<div id="lancement"></div>');
    serveur({ me: jamais });
    renderAt('/login');
    expect(await screen.findByLabelText('Email')).toBeInTheDocument();
    await waitFor(() => expect(document.getElementById('lancement')).toHaveClass('lancement--fin'));
    finLancement(); // sans effet : déjà retiré une fois
    document.getElementById('lancement')?.remove();
  });

  it('juste après la connexion, le compte est gardé : la réouverture n’attend pas le serveur', async () => {
    const srv = serveur({ me: async () => json(401, { error: 'Non connecté' }) }, (chemin) =>
      chemin === '/workouts?active=true&limit=1' ? json(200, { items: [], total: 0 }) : undefined,
    );
    renderAt('/login');
    srv.login = json(200, ME);
    srv.me = jamais; // le serveur tarde : seul ce que l'app garde elle-même compte
    seConnecter();
    await screen.findByRole('heading', { level: 1, name: 'On fait quoi\u00a0?' });
    await waitFor(() => expect(JSON.parse(localStorage.getItem('sport-suivi:me') ?? 'null')).toMatchObject({ id: ME.id }));
    cleanup(); // l'app est fermée puis rouverte, le serveur tarde
    srv.me = jamais;
    renderAt('/');
    expect(await screen.findByRole('button', { name: /^Noter ma séance/ })).toBeInTheDocument();
  });

  it('connexion faite avant la réponse de la vérification (3G lente) : son 401 arrivé après ne renvoie pas à la connexion', async () => {
    let ancien: (r: Response) => void = () => undefined;
    const srv = serveur({ me: () => new Promise((r) => (ancien = r)) }, (chemin) =>
      chemin === '/workouts?active=true&limit=1' ? json(200, { items: [], total: 0 }) : undefined,
    );
    const router = renderAt('/login');
    srv.login = json(200, ME);
    srv.me = jamais;
    seConnecter();
    await screen.findByRole('heading', { level: 1, name: 'On fait quoi\u00a0?' });
    ancien(json(401, { error: 'Non connecté' })); // réponse de la vérification partie avant la connexion
    await new Promise((r) => setTimeout(r, 50));
    expect(router.state.location.pathname).toBe('/');
    expect(JSON.parse(localStorage.getItem('sport-suivi:me') ?? 'null')).toMatchObject({ id: ME.id });
  });

  it('s’ouvre tout de suite même si le serveur ne répond pas encore', async () => {
    garderCompte();
    serveur({ me: jamais });
    renderAt('/');
    expect(await screen.findByRole('heading', { level: 1, name: 'On fait quoi\u00a0?' })).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: /^Noter ma séance/ })).toBeInTheDocument();
  });

  it('session refusée (401) pendant une séance : connexion, séance et file gardées ; le même compte reprend là où il en était', async () => {
    garderCompte();
    await seanceEnFile();
    const srv = serveur({ me: async () => json(401, { error: 'Non connecté' }), refuse: true });
    const router = renderAt('/seance/w1');
    await screen.findByRole('heading', { level: 1, name: /connexion$/ });
    const garde = await readState();
    expect(garde.active?.id).toBe('w1');
    expect(garde.outbox).toHaveLength(1);
    expect(srv.ecritures).toEqual([]); // rien n'est envoyé sans session

    srv.me = async () => json(200, ME);
    srv.login = json(200, ME);
    srv.refuse = false;
    seConnecter();
    await waitFor(() => expect(router.state.location.pathname).toBe('/seance/w1'));
    expect(await screen.findByRole('heading', { level: 1, name: 'Première machine' })).toBeInTheDocument();
    await waitFor(() => expect(srv.ecritures).toEqual(['POST /workouts'])); // la file repart
  });

  it('un autre compte se connecte après le 401 : rien du précédent en mémoire (historique du premier compte)', async () => {
    garderCompte();
    let reponseMe: (r: Response) => void = () => undefined;
    let compte = ME.id;
    const PAGE = { items: [{ id: 'h1', startedAt: '2026-12-20T10:00:00.000Z', finishedAt: '2026-12-20T11:00:00.000Z', note: null, exerciseCount: 4, split: { slug: 'pull', name: 'Dos / biceps' }, hasPr: false }], total: 1 };
    const srv = serveur({ me: () => new Promise((r) => (reponseMe = r)), refuse: true }, (chemin) =>
      chemin.startsWith('/workouts?') && compte === ME.id ? json(200, PAGE) : undefined,
    );
    renderAt('/historique');
    // Le premier compte voit son historique, puis le serveur refuse sa session.
    expect((await screen.findAllByText(/Dos \/ biceps/)).length).toBeGreaterThan(0);
    reponseMe(json(401, { error: 'Non connecté' }));
    await screen.findByRole('heading', { level: 1, name: /connexion$/ });

    compte = AUTRE.id; // ses requêtes restent sans réponse : seul ce qui est en mémoire pourrait s'afficher
    srv.me = async () => json(200, AUTRE);
    srv.login = json(200, AUTRE);
    seConnecter(AUTRE.email);
    expect(await screen.findByRole('heading', { level: 1, name: 'Historique' })).toBeInTheDocument();
    expect(screen.queryByText(/Dos \/ biceps/)).toBeNull();
  });

  it('un autre compte se connecte après le 401 : la séance en pause du premier n’apparaît pas et n’est jamais envoyée', async () => {
    garderCompte();
    await seanceEnFile();
    const srv = serveur({ me: async () => json(401, { error: 'Non connecté' }), refuse: true }, (chemin) =>
      chemin === '/workouts?active=true&limit=1' ? json(200, { items: [], total: 0 }) : undefined,
    );
    renderAt('/');
    await screen.findByRole('heading', { level: 1, name: /connexion$/ });
    srv.refuse = false;
    srv.me = async () => json(200, AUTRE);
    srv.login = json(200, AUTRE);
    seConnecter(AUTRE.email);
    expect(await screen.findByRole('heading', { level: 1, name: 'On fait quoi\u00a0?' })).toBeInTheDocument();
    await waitFor(async () => expect((await readState()).owner).toBe(AUTRE.id));
    expect(screen.queryByRole('link', { name: /Reprendre/ })).toBeNull();
    expect((await readState()).active).toBeNull();
    expect(srv.ecritures).toEqual([]);
  });
});
