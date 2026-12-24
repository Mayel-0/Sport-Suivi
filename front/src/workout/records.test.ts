import { describe, expect, it } from 'vitest';
import type { ExerciseStats } from '../api';
import { latestRecord, nextSetDefaults, objectifAtteint, prSetIds, sameSetLastTime } from './records';
import type { LocalExercise } from './store';

const stats = (pr: ExerciseStats['pr']): ExerciseStats => ({ last: null, pr, e1rm: null, history: [] });
const exercise = (sets: LocalExercise['sets'], previous?: ExerciseStats, kind: LocalExercise['kind'] = 'weighted'): LocalExercise => ({
  id: 'we',
  exerciseId: 1,
  name: 'Presse',
  kind,
  sets,
  previous,
});
const set = (id: string, weightKg: number | null, reps: number, isWarmup = false) => ({ id, weightKg, reps, isWarmup });
const PR_70x4 = { weightKg: 70, reps: 4, workoutId: 'w', date: '2026-12-01' };

describe('PR battu pendant la séance', () => {
  it('bat le PR d’avant, puis la meilleure série de la séance ; à poids égal, aux répétitions', () => {
    const sets = [set('a', 70, 4), set('b', 70, 5), set('c', 70, 5), set('d', 72.5, 1)];
    expect([...prSetIds(exercise(sets, stats(PR_70x4)))]).toEqual(['b', 'd']);
  });

  it('ignore l’échauffement', () => {
    expect(prSetIds(exercise([set('a', 100, 5, true)], stats(PR_70x4))).size).toBe(0);
  });

  it('rien tant que le PR d’avant est inconnu (hors ligne)', () => {
    expect(prSetIds(exercise([set('a', 100, 5)])).size).toBe(0);
  });

  it('première fois : la première série n’est pas un PR battu, la suivante meilleure oui', () => {
    expect([...prSetIds(exercise([set('a', 50, 10), set('b', 55, 10)], stats(null)))]).toEqual(['b']);
  });

  it('poids du corps : aux répétitions', () => {
    const pr = { ...PR_70x4, weightKg: null, reps: 20 };
    expect([...prSetIds(exercise([set('a', null, 20), set('b', null, 21)], stats(pr), 'bodyweight'))]).toEqual(['b']);
  });
});

it('préremplit avec la série précédente, sinon la première de la dernière fois', () => {
  const last = { workoutId: 'w', date: '2026-12-01', sets: [{ weightKg: 60, reps: 10 }], best: { weightKg: 60, reps: 10 } };
  const previous = { ...stats(null), last };
  expect(nextSetDefaults(exercise([], previous))).toEqual({ weightKg: 60, reps: 10 });
  expect(nextSetDefaults(exercise([set('a', 65, 8)], previous))).toEqual({ weightKg: 65, reps: 8 });
  expect(nextSetDefaults(exercise([]))).toBeNull();
});

it('après un échauffement, repart de la dernière fois et non de l’échauffement', () => {
  const last = { workoutId: 'w', date: '2026-12-01', sets: [{ weightKg: 60, reps: 10 }, { weightKg: 60, reps: 7 }], best: { weightKg: 60, reps: 10 } };
  const previous = { ...stats(null), last };
  expect(nextSetDefaults(exercise([set('e', 40, 12, true)], previous))).toEqual({ weightKg: 60, reps: 10 });
  expect(nextSetDefaults(exercise([set('e', 40, 12, true)]))).toEqual({ weightKg: 40, reps: 12 });
  expect(sameSetLastTime(exercise([], previous), 2)).toEqual({ weightKg: 60, reps: 7 });
  expect(sameSetLastTime(exercise([], previous), 3)).toBeNull();
});

describe('dernier PR battu', () => {
  it('donne le record battu : celui d’avant la séance avec sa date, ou une série de la séance', () => {
    expect(latestRecord(exercise([set('a', 75, 3)], stats(PR_70x4)))).toEqual({ set: set('a', 75, 3), before: PR_70x4, date: '2026-12-01' });
    expect(latestRecord(exercise([set('a', 75, 3), set('b', 80, 2)], stats(PR_70x4)))).toEqual({ set: set('b', 80, 2), before: set('a', 75, 3), date: null });
  });

  it('rien si la dernière série de travail ne bat pas le record, ou s’il est inconnu', () => {
    expect(latestRecord(exercise([set('a', 75, 3), set('b', 60, 8)], stats(PR_70x4)))).toBeNull();
    expect(latestRecord(exercise([set('a', 75, 3)]))).toBeNull();
    expect(latestRecord(exercise([set('a', 75, 3), set('w', 20, 10, true)], stats(PR_70x4)))?.set.id).toBe('a');
  });
});

describe('objectif de « Refaire » (doré)', () => {
  it('la première série de travail au moins égale à la cible', () => {
    const target = { weightKg: 57.5, reps: 10, change: '+2,5 kg' };
    expect(objectifAtteint({ ...exercise([set('a', 57.5, 9)]), target })).toBeNull();
    expect(objectifAtteint({ ...exercise([set('w', 60, 12, true), set('a', 57.5, 9), set('b', 57.5, 10)]), target })?.id).toBe('b');
    expect(objectifAtteint(exercise([set('a', 80, 10)]))).toBeNull();
  });
});
