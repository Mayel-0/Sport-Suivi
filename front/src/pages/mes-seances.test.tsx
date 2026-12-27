import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SavedWorkout } from '../api';
import { loggedIn, renderAt, type Reply } from '../test-utils';
import { REBOND_MS } from '../workout/SetForm';
import { readState, transact } from '../workout/store';

const ok = (body: unknown): Reply => ({ status: 200, body });
const PECS: SavedWorkout = {
  id: '11111111-1111-4111-8111-111111111111',
  name: 'Pecs du jeudi',
  isFavorite: false,
  createdAt: '2026-12-10T10:00:00.000Z',
  lastDoneAt: '2026-12-17T19:00:00.000Z',
  exercises: [
    { exerciseId: 7, name: 'Pec deck (butterfly)', kind: 'weighted', picto: 'ecarte', last: { weightKg: 40, reps: 10 }, stepKg: 2.5 },
    { exerciseId: 9, name: 'Curl pupitre', kind: 'weighted', picto: null, last: { weightKg: 20, reps: 10 }, stepKg: 5 },
    { exerciseId: 8, name: 'Dips', kind: 'bodyweight', picto: 'dips', last: { weightKg: null, reps: 8 }, stepKg: null },
  ],
};
const DOS: SavedWorkout = { ...PECS, id: '22222222-2222-4222-8222-222222222222', name: 'Dos lourd', isFavorite: true, lastDoneAt: null, exercises: [] };

/** Écran Mes séances, ouvert directement. */
async function mesSeances(items: SavedWorkout[] | 'network-error', extra: Record<string, Reply> = {}) {
  await transact((s) => ({ ...s, owner: 'u1'}));
  loggedIn({
    'GET /api/workouts?active=true&limit=1': ok({ items: [], total: 0 }),
    'GET /api/workouts?limit=5': ok({ items: [], total: 0 }),
    'GET /api/saved-workouts': items === 'network-error' ? items : ok({ items }),
    'GET /api/exercises?limit=30&offset=0': ok({ items: [{ id: 7, name: 'Pec deck (butterfly)', kind: 'weighted', picto: 'ecarte', primaryMuscles: [{ slug: 'chest', name: 'Pectoraux' }], secondaryMuscles: [], portions: [], originalName: null, equipment: 'machine', equipmentName: 'Machine', isCustom: false, last: null }], total: 1 }),
    ...extra,
  });
  renderAt('/mes-seances');
  return screen.findByRole('heading', { level: 1, name: 'Mes séances' });
}

afterEach(() => vi.unstubAllGlobals());

describe('mes séances', () => {
  it('vide : dit comment en garder une ; préparer une séance à l’avance marche sans réseau', async () => {
    await mesSeances('network-error');
    // Pas de liste reçue ni gardée : on le dit.
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Préparer une séance' }));
    fireEvent.change(screen.getByLabelText('Nom'), { target: { value: '  Pecs du soir ' } });
    fireEvent.click(await screen.findByRole('button', { name: 'Ajouter Pec deck (butterfly)' }));
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));

    expect(await screen.findByText('Pecs du soir')).toBeInTheDocument();
    const state = await readState();
    expect(state.saved).toEqual([expect.objectContaining({ name: 'Pecs du soir', isFavorite: false })]);
    const op = state.outbox.find((o) => o.path === '/saved-workouts');
    expect(op).toMatchObject({ method: 'POST', body: { id: state.saved![0].id, name: 'Pecs du soir', exerciseIds: [7] } });
  });

  it('favorites d’abord ; l’étoile se bascule en un geste, gardée sur le téléphone', async () => {
    await mesSeances([PECS, DOS]);
    expect(await screen.findByRole('list', { name: 'Favorites' })).toHaveTextContent('Dos lourd');
    expect(screen.getByRole('list', { name: 'Les autres' })).toHaveTextContent('Pecs du jeudi');
    expect(screen.getByText('3 machines · jeu. 17 déc.')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Pecs du jeudi en favori' }));
    await waitFor(() => expect(screen.getByRole('list', { name: 'Favorites' })).toHaveTextContent('Pecs du jeudi'));
    expect(screen.getByRole('button', { name: 'Pecs du jeudi en favori' })).toHaveAttribute('aria-pressed', 'true');
    expect((await readState()).outbox.at(-1)).toMatchObject({ method: 'PATCH', path: `/saved-workouts/${PECS.id}`, body: { isFavorite: true } });
  });

  it('refaire : date, dernière fois, Plus par défaut (R2) et ce qui change ; la séance part avec ses cibles', async () => {
    await mesSeances([PECS]);
    fireEvent.click(await screen.findByRole('button', { name: 'Refaire Pecs du jeudi' }));
    const feuille = within(await screen.findByRole('dialog'));
    expect(feuille.getByText('Dernière fois le jeu. 17 déc.')).toBeInTheDocument();
    expect(feuille.getByRole('radio', { name: 'Plus' })).toHaveAttribute('aria-checked', 'true');
    const ligne = (nom: string) => feuille.getByText(nom).closest('li')!;
    expect(ligne('Pec deck (butterfly)')).toHaveTextContent('Dernière fois 40 kg × 10');
    expect(ligne('Pec deck (butterfly)')).toHaveTextContent('42,5 kg × 10 +2,5 kg'); // cran 6 % de la charge
    expect(ligne('Curl pupitre')).toHaveTextContent('20 kg × 11 +1 rep'); // cran 25 % : une rep de plus
    expect(ligne('Dips')).toHaveTextContent('9 reps +1 rep');

    fireEvent.click(feuille.getByRole('radio', { name: 'Moins' }));
    expect(ligne('Pec deck (butterfly)')).toHaveTextContent('37,5 kg × 10 −2,5 kg');
    fireEvent.click(feuille.getByRole('radio', { name: 'Plus' }));
    fireEvent.click(feuille.getByRole('button', { name: 'Commencer' }));

    expect(await screen.findByRole('heading', { level: 1, name: 'Pec deck (butterfly)' })).toBeInTheDocument();
    await new Promise((r) => setTimeout(r, REBOND_MS + 20)); // double appui ignoré à l'arrivée de l'écran
    fireEvent.click(screen.getByRole('button', { name: 'C’est parti' }));
    expect(await screen.findByRole('button', { name: 'Valider 42,5 kg × 10' })).toBeInTheDocument(); // prérempli avec la cible
    const { active, outbox } = await readState();
    expect(active).toMatchObject({ title: 'Pecs du jeudi', savedWorkoutId: PECS.id });
    expect(active!.exercises.map((e) => e.target?.change)).toEqual(['+2,5\u00a0kg', '+1\u00a0rep', '+1\u00a0rep']);
    expect(outbox.find((o) => o.path === '/workouts')).toMatchObject({ body: { savedWorkoutId: PECS.id } });
  });

  it('modifier : renommer, retirer une machine ; supprimer en deux gestes', async () => {
    await mesSeances([PECS]);
    fireEvent.click(await screen.findByRole('button', { name: 'Modifier Pecs du jeudi' }));
    fireEvent.change(screen.getByLabelText('Nom'), { target: { value: 'Pecs courts' } });
    fireEvent.click(screen.getByRole('button', { name: 'Retirer Dips' }));
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
    expect(await screen.findByText('Pecs courts')).toBeInTheDocument();
    expect((await readState()).outbox.at(-1)).toMatchObject({ method: 'PATCH', body: { name: 'Pecs courts', exerciseIds: [7, 9] } });

    fireEvent.click(screen.getByRole('button', { name: 'Modifier Pecs courts' }));
    fireEvent.click(screen.getByRole('button', { name: 'Supprimer cette séance' }));
    fireEvent.click(screen.getByRole('button', { name: 'Supprimer la séance gardée' }));
    expect(await screen.findByText('Aucune séance gardée.')).toBeInTheDocument();
    expect((await readState()).outbox.at(-1)).toMatchObject({ method: 'DELETE', path: `/saved-workouts/${PECS.id}` });
  });
});
