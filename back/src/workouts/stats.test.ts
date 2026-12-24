import { describe, expect, it } from 'vitest';
import { computeStats, estimateOneRepMax, type StatRow } from './stats.js';

const DAY1 = new Date('2026-12-01T18:00:00Z');
const DAY2 = new Date('2026-12-04T18:00:00Z');
const row = (weightKg: number | null, reps: number, workoutId = 'w1', startedAt = DAY1): StatRow => ({
  weightKg,
  reps,
  workoutId,
  startedAt,
});

describe('1RM estimé (Epley)', () => {
  it('1 répétition : le poids lui-même', () => expect(estimateOneRepMax({ weightKg: 100, reps: 1 })).toBe(100));
  it('60 kg × 10 ≈ 80 kg, 70 kg × 5 ≈ 81,7 kg', () => {
    expect(estimateOneRepMax({ weightKg: 60, reps: 10 })).toBe(80);
    expect(estimateOneRepMax({ weightKg: 70, reps: 5 })).toBe(81.7);
  });
  it('pas d’estimation au-delà de 10 répétitions (R11) ni sans charge', () => {
    expect(estimateOneRepMax({ weightKg: 60, reps: 10 })).toBe(80);
    expect(estimateOneRepMax({ weightKg: 40, reps: 11 })).toBeNull();
    expect(estimateOneRepMax({ weightKg: null, reps: 5 })).toBeNull();
  });
});

describe('PR', () => {
  it('aucune série : rien', () => {
    expect(computeStats('weighted', [], 20)).toEqual({ last: null, pr: null, e1rm: null, history: [] });
  });

  it('charge : le plus lourd ; à poids égal, le plus de répétitions', () => {
    const stats = computeStats('weighted', [row(60, 10), row(70, 3), row(70, 5, 'w2', DAY2), row(65, 8, 'w2', DAY2)], 20);
    expect(stats.pr).toEqual({ weightKg: 70, reps: 5, workoutId: 'w2', date: DAY2 });
  });

  it('1RM estimé : 60 × 10 bat 70 × 3, et 20 répétitions ne comptent pas', () => {
    const stats = computeStats('weighted', [row(60, 10), row(70, 3), row(65, 20)], 20);
    expect(stats.e1rm).toMatchObject({ weightKg: 60, reps: 10, valueKg: 80 });
  });

  it('poids du corps : le plus de répétitions, sans 1RM', () => {
    const stats = computeStats('bodyweight', [row(null, 15), row(null, 22, 'w2', DAY2), row(null, 18, 'w2', DAY2)], 20);
    expect(stats.pr).toMatchObject({ reps: 22 });
    expect(stats.e1rm).toBeNull();
  });
});

describe('PR au poids du corps avec lest', () => {
  it('le lest le plus lourd gagne, puis les répétitions ; sans lest, les répétitions', () => {
    const rows = [row(null, 30), row(5, 8), row(5, 10, 'w2', DAY2), row(2.5, 15, 'w2', DAY2)];
    expect(computeStats('bodyweight', rows, 20).pr).toMatchObject({ weightKg: 5, reps: 10 });
    expect(computeStats('bodyweight', [row(null, 12), row(null, 14)], 20).pr).toMatchObject({ weightKg: null, reps: 14 });
  });
});

describe('dernière fois et historique', () => {
  it('séances les plus récentes d’abord, séries dans l’ordre, meilleure série', () => {
    const stats = computeStats('weighted', [row(60, 10), row(62.5, 8), row(65, 6, 'w2', DAY2), row(65, 5, 'w2', DAY2)], 20);
    expect(stats.last).toEqual({
      workoutId: 'w2',
      date: DAY2,
      sets: [{ weightKg: 65, reps: 6 }, { weightKg: 65, reps: 5 }],
      best: { weightKg: 65, reps: 6 },
    });
    expect(stats.history.map((h) => h.workoutId)).toEqual(['w2', 'w1']);
  });

  it('limite l’historique, pas le PR', () => {
    const stats = computeStats('weighted', [row(100, 1), row(60, 5, 'w2', DAY2)], 1);
    expect(stats.history).toHaveLength(1);
    expect(stats.pr).toMatchObject({ weightKg: 100 });
  });
});

describe('Drop set (R10)', () => {
  it('PR, 1RM et dernière fois sur le 1er palier, baisses gardées pour l’affichage', () => {
    const stats = computeStats('weighted', [{ ...row(18, 8), drops: [{ weightKg: 15, reps: 2 }] }], 20);
    expect(stats.pr).toMatchObject({ weightKg: 18, reps: 8 });
    expect(stats.e1rm?.valueKg).toBe(22.8);
    expect(stats.last?.best).toEqual({ weightKg: 18, reps: 8 });
    expect(stats.last?.sets).toEqual([{ weightKg: 18, reps: 8, drops: [{ weightKg: 15, reps: 2 }] }]);
  });
});
