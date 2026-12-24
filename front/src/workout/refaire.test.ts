import { describe, expect, it } from 'vitest';
import { cible } from './refaire';

const machine = (weightKg: number | null, reps: number, stepKg: number | null, kind: 'weighted' | 'bodyweight' = 'weighted') => ({ kind, last: { weightKg, reps }, stepKg });

describe('refaire : Plus, Pareil, Moins (R2 du guide)', () => {
  it('Plus : un cran quand il fait 10 % de la charge ou moins (40 kg, cran 2,5 kg)', () => {
    expect(cible(machine(40, 10, 2.5), 'plus')).toEqual({ weightKg: 42.5, reps: 10, change: '+2,5\u00a0kg' });
    expect(cible(machine(150, 8, 5), 'plus')).toEqual({ weightKg: 155, reps: 8, change: '+5\u00a0kg' });
  });

  it('Plus : cran trop gros (20 kg, cran 5 kg = 25 %) → une répétition de plus, même charge', () => {
    expect(cible(machine(20, 10, 5), 'plus')).toEqual({ weightKg: 20, reps: 11, change: '+1\u00a0rep' });
  });

  it('Plus sans cran connu (une seule charge saisie) : pas de hausse de charge, une répétition de plus', () => {
    expect(cible(machine(60, 8, null), 'plus')).toEqual({ weightKg: 60, reps: 9, change: '+1\u00a0rep' });
  });

  it('poids du corps : seules les répétitions bougent, le lest reste', () => {
    expect(cible(machine(null, 10, null, 'bodyweight'), 'plus')).toEqual({ weightKg: null, reps: 11, change: '+1\u00a0rep' });
    expect(cible(machine(10, 8, 2.5, 'bodyweight'), 'moins')).toEqual({ weightKg: 10, reps: 7, change: '−1\u00a0rep' });
  });

  it('Pareil et Moins', () => {
    expect(cible(machine(40, 10, 2.5), 'pareil')).toEqual({ weightKg: 40, reps: 10, change: 'pareil' });
    expect(cible(machine(40, 10, 2.5), 'moins')).toEqual({ weightKg: 37.5, reps: 10, change: '−2,5\u00a0kg' });
    expect(cible(machine(20, 1, 5), 'moins')).toEqual({ weightKg: 20, reps: 1, change: 'pareil' });
  });

  it('première fois sur la machine : pas de cible', () => {
    expect(cible({ kind: 'weighted', last: null, stepKg: null }, 'plus')).toBeNull();
  });
});
