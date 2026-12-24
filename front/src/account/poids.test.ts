import { describe, expect, it } from 'vitest';
import { pointsCourbe } from './poids';

const BOITE = { largeur: 320, hauteur: 120, marge: 8 };
const pesee = (measuredOn: string, weightKg: number) => ({ id: measuredOn + weightKg, measuredOn, weightKg });

describe('courbe du poids', () => {
  it('place les points selon leur date : 1er, 10 et 24 décembre', () => {
    // Ordre de l'API : la plus récente d'abord.
    const points = pointsCourbe([pesee('2026-12-24', 80), pesee('2026-12-10', 81), pesee('2026-12-01', 82)], BOITE);
    // 304 px utiles pour 23 jours : le 10 est à 9/23 de la largeur, pas au milieu.
    expect(points.map(([x]) => x)).toEqual([8, 127, 312]);
    expect(points.map(([, y]) => y)).toEqual([8, 60, 112]);
  });

  it('toutes du même jour : intervalles égaux, dans l’ordre de saisie', () => {
    const points = pointsCourbe([pesee('2026-12-24', 79), pesee('2026-12-24', 80), pesee('2026-12-24', 81)], BOITE);
    expect(points).toEqual([
      [8, 8],
      [160, 60],
      [312, 112],
    ]);
  });

  it('poids constant : ligne droite en haut, sans division par zéro', () => {
    expect(pointsCourbe([pesee('2026-12-02', 80), pesee('2026-12-01', 80)], BOITE)).toEqual([
      [8, 8],
      [312, 8],
    ]);
  });
});
