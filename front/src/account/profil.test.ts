import { describe, expect, it } from 'vitest';
import { FOURCHETTE_DEFAUT, fourchetteDe, lireNombre, machinesSelon } from './profil';

describe('fourchette de répétitions (R1)', () => {
  it('8 à 12 sans réponse, pour un débutant et pour les objectifs sans fourchette propre', () => {
    expect(fourchetteDe(undefined)).toEqual(FOURCHETTE_DEFAUT);
    expect(fourchetteDe({ goal: 'muscle', level: 'beginner' })).toEqual({ bas: 8, haut: 12 });
    expect(fourchetteDe({ goal: 'fat_loss' })).toEqual({ bas: 8, haut: 12 });
    expect(fourchetteDe({ goal: 'fitness', level: 'advanced' })).toEqual({ bas: 8, haut: 12 });
  });
  it('force : 1 à 6 à partir d’intermédiaire, sinon 8 à 12 ; muscle : 6 à 12', () => {
    expect(fourchetteDe({ goal: 'strength', level: 'advanced' })).toEqual({ bas: 1, haut: 6 });
    expect(fourchetteDe({ goal: 'strength', level: null })).toEqual({ bas: 8, haut: 12 });
    expect(fourchetteDe({ goal: 'muscle', level: 'intermediate' })).toEqual({ bas: 6, haut: 12 });
  });
});

describe('profil', () => {
  it('intensité → 3, 4 ou 5 machines, rien sans réponse', () => {
    expect([machinesSelon('light'), machinesSelon('normal'), machinesSelon('hard'), machinesSelon(null)]).toEqual([3, 4, 5, null]);
  });
  it('lit « 80,5 » et « 80.5 », vide = null, le reste = NaN', () => {
    expect(lireNombre(' 80,5 ')).toBe(80.5);
    expect(lireNombre('178')).toBe(178);
    expect(lireNombre('')).toBeNull();
    expect(lireNombre('80 kg')).toBeNaN();
  });
});
