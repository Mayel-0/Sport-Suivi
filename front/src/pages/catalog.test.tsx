import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Exercise } from '../api';
import { loggedIn, ME, renderAt } from '../test-utils';

const GROUPS = [
  { slug: 'chest', name: 'Pectoraux' },
  { slug: 'quads', name: 'Quadriceps' },
];
const PRESSE: Exercise = {
  id: 7,
  name: 'Presse à cuisses',
  originalName: 'Leg Press',
  equipment: 'machine',
  equipmentName: 'Machine',
  kind: 'weighted',
  isCustom: false,
  primaryMuscles: [{ slug: 'quads', name: 'Quadriceps' }],
  secondaryMuscles: [{ slug: 'glutes', name: 'Fessiers' }],
  portions: [],
};
const PEC_DECK: Exercise = { ...PRESSE, id: 8, name: 'Pec deck (butterfly)', originalName: 'Butterfly', primaryMuscles: [{ slug: 'chest', name: 'Pectoraux' }], secondaryMuscles: [] };

const page = (items: Exercise[], total = items.length) => ({ status: 200, body: { items, total } });

afterEach(() => vi.unstubAllGlobals());

/** Repères de la fiche une fois les vrais chiffres arrivés (le gabarit de chargement, inerte, est remplacé). */
async function reperesArrives() {
  await waitFor(() => expect(screen.getByRole('region', { name: 'Repères' })).not.toHaveAttribute('inert'));
  return screen.getByRole('region', { name: 'Repères' });
}

describe('catalogue', () => {
  it('cherche « presse » et affiche la machine en français avec son lien', async () => {
    loggedIn({
      'GET /api/muscle-groups': { status: 200, body: GROUPS },
      'GET /api/exercises?limit=30&offset=0': page([PRESSE, PEC_DECK]),
      'GET /api/exercises?limit=30&offset=0&q=presse': page([PRESSE]),
    });
    const router = renderAt('/exercices');
    expect(await screen.findByText('2 exercices')).toBeInTheDocument();

    fireEvent.change(screen.getByRole('searchbox', { name: 'Chercher une machine' }), { target: { value: 'presse' } });
    expect(await screen.findByText('1 exercice', {}, { timeout: 2000 })).toBeInTheDocument();
    expect(router.state.location.search).toBe('?q=presse');
    const link = screen.getByRole('link', { name: /Presse à cuisses/ });
    expect(link).toHaveAttribute('href', '/exercices/7');
    expect(link).toHaveTextContent('Machine');
  });

  it('sépare les exercices déjà faits, avec leur dernière perf, des autres', async () => {
    loggedIn({
      'GET /api/muscle-groups': { status: 200, body: GROUPS },
      'GET /api/exercises?limit=30&offset=0': page([
        { ...PRESSE, last: { weightKg: 120, reps: 8 } },
        { ...PEC_DECK, last: null },
        { ...PRESSE, id: 9, name: 'Leg curl', primaryMuscles: [{ slug: 'hamstrings', name: 'Ischio-jambiers' }], secondaryMuscles: [], last: null },
      ]),
    });
    renderAt('/exercices');
    const faits = within(await screen.findByRole('region', { name: 'Déjà faits' }));
    expect(faits.getByRole('link', { name: /Presse à cuisses/ })).toHaveTextContent('120 kg × 8');
    expect(within(screen.getByRole('region', { name: 'Les autres' })).getByRole('link', { name: /Pec deck/ })).toBeInTheDocument();
    // Chaque ligne montre la vue où son muscle principal se voit : ischios de dos, quadriceps de face.
    const curl = screen.getByRole('link', { name: /Leg curl/ });
    expect(curl.querySelector('figure')).toHaveAttribute('data-vue', 'dos');
    expect(curl.querySelector('.corps__muscle--principal')).not.toBeNull();
    expect(faits.getByRole('link', { name: /Presse à cuisses/ }).querySelector('figure')).toHaveAttribute('data-vue', 'face');
  });

  it('filtre par groupe musculaire et par matériel, en un geste chacun', async () => {
    loggedIn({
      'GET /api/muscle-groups': { status: 200, body: GROUPS },
      'GET /api/exercises?limit=30&offset=0': page([PRESSE, PEC_DECK]),
      'GET /api/exercises?limit=30&offset=0&muscle=chest': page([PEC_DECK]),
      'GET /api/exercises?limit=30&offset=0&muscle=chest&equipment=machine': page([PEC_DECK]),
    });
    const router = renderAt('/exercices');
    const groupes = within(await screen.findByRole('group', { name: 'Groupe musculaire' }));
    fireEvent.click(await groupes.findByRole('button', { name: 'Pecs' }));
    expect(await screen.findByText('1 exercice')).toBeInTheDocument();
    expect(groupes.getByRole('button', { name: 'Pecs' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByText('Presse à cuisses')).not.toBeInTheDocument();

    fireEvent.click(within(screen.getByRole('group', { name: 'Matériel' })).getByRole('button', { name: 'Machine' }));
    await vi.waitFor(() => expect(router.state.location.search).toBe('?muscle=chest&equipment=machine'));
    // Toucher le groupe actif l'enlève.
    fireEvent.click(groupes.getByRole('button', { name: 'Pecs' }));
    await vi.waitFor(() => expect(router.state.location.search).toBe('?equipment=machine'));
  });

  it('affiche plus de résultats à la demande', async () => {
    loggedIn({
      'GET /api/muscle-groups': { status: 200, body: GROUPS },
      'GET /api/exercises?limit=30&offset=0': page([PRESSE], 2),
      'GET /api/exercises?limit=30&offset=1': page([PEC_DECK], 2),
    });
    renderAt('/exercices');
    fireEvent.click(await screen.findByRole('button', { name: 'Afficher plus' }));
    expect(await screen.findByText('Pec deck (butterfly)')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Afficher plus' })).not.toBeInTheDocument();
  });

  it('rien ne correspond : le dit et propose de créer sa machine, qui s’ouvre ensuite', async () => {
    const fetchMock = loggedIn({
      'GET /api/muscle-groups': { status: 200, body: GROUPS },
      'GET /api/exercises?limit=30&offset=0&q=presse+bordeaux': page([]),
      'POST /api/exercises': { status: 201, body: { ...PRESSE, id: 42, name: 'presse bordeaux', isCustom: true } },
      'GET /api/exercises/42': { status: 200, body: { ...PRESSE, id: 42, name: 'presse bordeaux', isCustom: true } },
    });
    const router = renderAt('/exercices?q=presse%20bordeaux');
    expect(await screen.findByText('Rien pour « presse bordeaux »')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Créer ma machine' }));
    const sheet = within(screen.getByRole('dialog', { name: 'Créer ma machine' }));
    expect(sheet.getByLabelText('Nom')).toHaveValue('presse bordeaux');
    expect(sheet.getByRole('button', { name: 'Créer la machine' })).toBeDisabled(); // muscle à choisir
    await sheet.findByRole('option', { name: 'Quadriceps' });
    fireEvent.change(sheet.getByLabelText('Muscle principal'), { target: { value: 'quads' } });
    fireEvent.click(sheet.getByRole('button', { name: 'Créer la machine' }));
    await vi.waitFor(() => expect(router.state.location.pathname).toBe('/exercices/42'));
    const [, init] = fetchMock.mock.calls.find(([url, i]) => url === '/api/exercises' && i?.method === 'POST')!;
    expect(JSON.parse(String(init?.body))).toEqual({ name: 'presse bordeaux', equipment: 'machine', primaryMuscles: ['quads'] });
  });

  it('signale une coupure réseau avec un bouton pour réessayer', async () => {
    loggedIn({ 'GET /api/exercises?limit=30&offset=0': 'network-error' });
    renderAt('/exercices');
    expect(await screen.findByRole('alert')).toHaveTextContent('Pas de connexion réseau');
    expect(screen.getByRole('button', { name: 'Réessayer' })).toBeInTheDocument();
  });
});

describe('fiche machine', () => {
  it('affiche le nom, le matériel, les muscles et le corps 2D quand la 3D est indisponible', async () => {
    loggedIn({ 'GET /api/exercises/7': { status: 200, body: PRESSE } });
    renderAt('/exercices/7');
    expect(await screen.findByRole('heading', { level: 1, name: 'Presse à cuisses' })).toBeInTheDocument();
    expect(screen.queryByText(/Leg Press/)).toBeNull(); // pas de nom anglais sur la fiche
    expect(screen.getByText(/^Machine/)).toBeInTheDocument();
    // jsdom n'a pas de WebGL : corps 2D, une vue, three.js jamais chargé.
    const corps = screen.getByRole('img', { name: 'Corps de face ou de dos : Quadriceps en rouge vif, Fessiers en rouge foncé' });
    expect(corps).toHaveAttribute('data-mode', '2d');
    expect(corps.querySelectorAll('figure')).toHaveLength(1);
    expect(screen.getByText('Touche un muscle')).toHaveAttribute('role', 'status');

    fireEvent.click(screen.getByRole('button', { name: 'Fessiers' }));
    expect(screen.getByRole('button', { name: 'Fessiers' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('Fessiers, muscle secondaire')).toBeInTheDocument();
    expect(corps.querySelector('figure')).toHaveAttribute('data-vue', 'dos'); // les fessiers se voient de dos
  });

  it('affiche les faisceaux d’un exercice revu, le secondaire signalé', async () => {
    const oiseau: Exercise = {
      ...PRESSE,
      name: 'Oiseau aux haltères',
      primaryMuscles: [{ slug: 'shoulders', name: 'Épaules' }],
      secondaryMuscles: [{ slug: 'traps', name: 'Trapèzes' }],
      portions: [
        { slug: 'shoulders_rear', name: 'Épaule arrière', role: 'primary' },
        { slug: 'back_thickness', name: 'Dos en épaisseur', role: 'secondary' },
      ],
    };
    loggedIn({ 'GET /api/exercises/7': { status: 200, body: oiseau } });
    renderAt('/exercices/7');
    expect(await screen.findByText(/^Faisceaux.: Épaule arrière, Dos en épaisseur \(secondaire\)$/)).toBeInTheDocument();
  });

  it('affiche la dernière fois, le PR et l’historique, chaque séance menant à son détail', async () => {
    const day = (date: string, sets: { weightKg: number; reps: number }[]) => ({ workoutId: `w-${date}`, date: `${date}T18:00:00.000Z`, sets, best: sets[0] });
    const history = [day('2026-12-20', [{ weightKg: 120, reps: 8 }, { weightKg: 120, reps: 6 }]), day('2026-12-15', [{ weightKg: 110, reps: 10 }])];
    loggedIn({
      'GET /api/exercises/7': { status: 200, body: PRESSE },
      'GET /api/exercises/7/stats': {
        status: 200,
        body: { last: history[0], pr: { weightKg: 120, reps: 8, workoutId: 'w-2026-12-20', date: history[0].date }, e1rm: { weightKg: 120, reps: 8, valueKg: 152, workoutId: 'w-2026-12-20', date: history[0].date }, history },
      },
    });
    renderAt('/exercices/7');
    const records = await reperesArrives();
    expect(within(records).getByText('8, 6 reps')).toBeInTheDocument();
    expect(within(records).getByText('1RM estimé 152 kg')).toBeInTheDocument();
    const past = within(screen.getByRole('region', { name: 'Historique' }));
    const rows = past.getAllByRole('row').slice(1).map((tr) => [...tr.querySelectorAll('td')].map((td) => td.textContent));
    expect(rows).toEqual([
      ['20 déc.', '120 × 8 PR', '2'],
      ['15 déc.', '110 × 10', '1'],
    ]);
    expect(past.getByRole('link', { name: '15 déc.' })).toHaveAttribute('href', '/historique/w-2026-12-15');
  });

  it('« Cran de la machine » : facultatif, appris de l’historique tant qu’il n’est pas réglé, puis enregistré', async () => {
    const stats = { last: null, pr: null, e1rm: null, history: [], stepKg: 5, incrementKg: null };
    const fetchMock = loggedIn({
      'GET /api/exercises/7': { status: 200, body: PRESSE },
      'GET /api/exercises/7/stats': { status: 200, body: stats },
      'PUT /api/exercises/7/increment': { status: 200, body: { exerciseId: 7, incrementKg: 2.5 } },
    });
    renderAt('/exercices/7');
    const cran = within(await screen.findByRole('form', { name: 'Cran de la machine' }));
    expect(cran.getByText(/Appris de tes séances\s: 5 kg\./)).toBeInTheDocument();
    fireEvent.change(cran.getByLabelText('kg'), { target: { value: '0' } });
    expect(cran.getByRole('button', { name: 'Enregistrer' })).toBeDisabled();
    fireEvent.change(cran.getByLabelText('kg'), { target: { value: '2,5' } });
    fireEvent.click(cran.getByRole('button', { name: 'Enregistrer' }));
    expect(await cran.findByText('Cran enregistré.')).toBeInTheDocument();
    const put = fetchMock.mock.calls.find(([url, init]) => url === '/api/exercises/7/increment' && init?.method === 'PUT');
    expect(JSON.parse(String(put![1]!.body))).toEqual({ incrementKg: 2.5 });
  });

  it('« Ajouter à la séance » commence une séance avec l’exercice, puis le retrouve', async () => {
    loggedIn({ 'GET /api/exercises/7': { status: 200, body: PRESSE } });
    const router = renderAt('/exercices/7');
    await screen.findByRole('heading', { level: 1, name: 'Presse à cuisses' }); // fiche arrivée, gabarit parti
    fireEvent.click(screen.getByRole('button', { name: 'Ajouter à la séance' }));
    await vi.waitFor(() => expect(router.state.location.pathname).toMatch(/^\/seance\//));
    expect(await screen.findByRole('heading', { level: 1, name: 'Presse à cuisses' })).toBeInTheDocument();
  });

  it('jamais fait : le dit, sans historique', async () => {
    loggedIn({
      'GET /api/exercises/7': { status: 200, body: PRESSE },
      'GET /api/exercises/7/stats': { status: 200, body: { last: null, pr: null, e1rm: null, history: [] } },
    });
    renderAt('/exercices/7');
    const records = within(await reperesArrives());
    expect(records.getAllByText('Première fois')).toHaveLength(2);
    expect(screen.queryByRole('region', { name: 'Historique' })).toBeNull();
  });

  it('exercice d’un autre compte ou inexistant : introuvable', async () => {
    loggedIn({ 'GET /api/exercises/99': { status: 404, body: { error: 'Exercice introuvable' } } });
    renderAt('/exercices/99');
    expect(await screen.findByRole('heading', { level: 1, name: 'Exercice introuvable' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Retour au catalogue' })).toHaveAttribute('href', '/exercices');
  });
});

describe('thème', () => {
  it('enregistre le thème choisi dans le compte et l’applique à la page', async () => {
    const fetchMock = loggedIn({ 'PATCH /api/me': { status: 200, body: { ...ME, theme: 'dark' } } });
    renderAt('/profil');
    const system = await screen.findByRole('radio', { name: 'Téléphone' });
    expect(system).toBeChecked();
    expect(document.documentElement.dataset.choix).toBe('systeme');

    fireEvent.click(screen.getByRole('radio', { name: 'Sombre' }));
    await vi.waitFor(() => expect(document.documentElement.dataset.theme).toBe('sombre'));
    expect(screen.getByRole('radio', { name: 'Sombre' })).toBeChecked();
    const [, init] = fetchMock.mock.calls.find(([url, i]) => url === '/api/me' && i?.method === 'PATCH')!;
    expect(JSON.parse(String(init?.body))).toEqual({ theme: 'dark' });
  });

  it('prévient si le thème n’a pas pu être enregistré', async () => {
    loggedIn({ 'PATCH /api/me': 'network-error' });
    renderAt('/profil');
    fireEvent.click(await screen.findByRole('radio', { name: 'Clair' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('thème non enregistré');
    expect(screen.getByRole('radio', { name: 'Téléphone' })).toBeChecked();
  });
});
