import { describe, expect, it } from 'vitest';
import type { ExerciseStats } from '../api';
import { calculerBilan, detailMuscle, niveau, titreTrophees } from './bilan';
import type { LocalExercise, LocalWorkout } from './store';

const stats = (primary: string[], secondary: string[], pr: ExerciseStats['pr'] = null): ExerciseStats => ({ last: null, pr, e1rm: null, history: [], muscles: { primary, secondary } });
const exo = (id: string, name: string, previous: ExerciseStats | undefined, sets: [number, number, boolean?][]): LocalExercise => ({
  id,
  exerciseId: 1,
  name,
  kind: 'weighted',
  previous,
  sets: sets.map(([weightKg, reps, isWarmup = false], i) => ({ id: `${id}-${i}`, weightKg, reps, isWarmup })),
});
const workout = (exercises: LocalExercise[]): LocalWorkout => ({ id: 'w', startedAt: '2026-12-24T18:00:00Z', exercises });

describe('bilan de séance', () => {
  it('les muscles travaillés sont mis en avant : 1 par machine en principal, 0,5 en secondaire', () => {
    const b = calculerBilan(
      workout([
        exo('a', 'Presse pectorale', stats(['chest'], ['triceps', 'shoulders']), [[60, 8]]),
        exo('b', 'Pec deck', stats(['chest'], ['shoulders']), [[40, 10]]),
        exo('c', 'Triceps poulie', stats(['triceps'], []), [[20, 12]]),
      ]),
    );
    expect(b.muscles.map((m) => [m.nom, m.score, m.niveau])).toEqual([
      ['Pecs', 2, 2],
      ['Triceps', 1.5, 2],
      ['Épaules', 1, 1],
    ]);
    expect(b.oublies).toContain('Abdos');
    expect(b.oublies).not.toContain('Pecs');
    expect(detailMuscle(b.muscles[1])).toBe('1 machine en principal, 1 en secondaire');
    expect(detailMuscle(b.muscles[2])).toBe('2 machines en secondaire');
  });

  it('une machine sans série de travail ne compte pas ; muscles inconnus (hors ligne) comptés à part', () => {
    const b = calculerBilan(workout([exo('a', 'Presse', stats(['quads'], []), [[100, 10, true]]), exo('b', 'Curl', undefined, [[12, 10]])]));
    expect(b.muscles).toEqual([]);
    expect(b.sansMuscles).toBe(1);
    expect(b.machines).toBe(1);
  });

  it('PR et objectifs atteints', () => {
    const pr = { weightKg: 60, reps: 8, workoutId: 'w0', date: '2026-12-10T18:00:00Z' };
    const avecObjectif = { ...exo('b', 'Tirage vertical', stats(['lats'], []), [[57.5, 10]]), target: { weightKg: 57.5, reps: 10, change: '+2,5 kg' } };
    const b = calculerBilan(workout([exo('a', 'Presse pectorale', stats(['chest'], [], pr), [[62.5, 8]]), avecObjectif]));
    expect(b.trophees).toEqual([
      { machine: 'Presse pectorale', valeur: '62,5 kg × 8', type: 'pr' },
      { machine: 'Tirage vertical', valeur: '57,5 kg × 10', type: 'objectif' },
    ]);
    expect(titreTrophees(b.trophees)).toBe('1 PR et 1 objectif');
  });

  it('teintes : 0 gris, puis 4 crans', () => {
    expect([0, 0.5, 1, 1.5, 2, 3, 3.5, 9].map(niveau)).toEqual([0, 1, 1, 2, 2, 3, 4, 4]);
  });
});
