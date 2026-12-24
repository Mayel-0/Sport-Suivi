import { describe, expect, it } from 'vitest';
import { formatSerie, totalReps } from './format';
import { peutBaisser, proposerBaisse } from './degressif';

describe('drop set', () => {
  it('affiche « 18 kg × 8 + 15 kg × 2 », 10 reps en tout', () => {
    const set = { weightKg: 18, reps: 8, drops: [{ weightKg: 15, reps: 2 }] };
    expect(formatSerie(set, 'weighted')).toBe('18 kg × 8 + 15 kg × 2');
    expect(totalReps(set)).toBe(10);
    expect(formatSerie({ weightKg: 10, reps: 6, drops: [{ weightKg: null, reps: 4 }] }, 'bodyweight')).toBe('Poids du corps + 10 kg × 6 + 4 reps');
  });

  it('propose 20 % plus bas, arrondi au cran inférieur', () => {
    expect(proposerBaisse({ weightKg: 18, reps: 8 }, 'weighted', 1)).toEqual({ weightKg: 14, reps: null });
    expect(proposerBaisse({ weightKg: 60, reps: 8 }, 'weighted', 2.5)).toEqual({ weightKg: 47.5, reps: null });
    // Sans cran connu : demi-kilo.
    expect(proposerBaisse({ weightKg: 18, reps: 8 }, 'weighted', null).weightKg).toBe(14);
  });

  it('part du dernier palier et baisse toujours d’au moins un cran', () => {
    expect(proposerBaisse({ weightKg: 60, reps: 8, drops: [{ weightKg: 50, reps: 3 }] }, 'weighted', 5).weightKg).toBe(40);
    expect(proposerBaisse({ weightKg: 10, reps: 8 }, 'weighted', 5).weightKg).toBe(5);
  });

  it('reprend les répétitions de la même baisse la dernière fois', () => {
    expect(proposerBaisse({ weightKg: 18, reps: 8 }, 'weighted', 3, { weightKg: 15, reps: 2 })).toEqual({ weightKg: 12, reps: 2 });
  });

  it('poids du corps : le lest baisse jusqu’à « sans lest »', () => {
    expect(proposerBaisse({ weightKg: 2.5, reps: 8 }, 'bodyweight', 2.5).weightKg).toBeNull();
    expect(peutBaisser({ weightKg: null, reps: 8 })).toBe(false);
    expect(peutBaisser({ weightKg: 20, reps: 8, drops: [{ weightKg: 0, reps: 2 }] })).toBe(false);
  });
});
