import { describe, expect, it } from 'vitest';
import { sensNavigation } from './mouvementVue';

describe('mouvement des écrans', () => {
  it('onglet de la navigation basse : fondu', () => {
    expect(sensNavigation('/', '/exercices', 'PUSH', false)).toBe('onglet');
    expect(sensNavigation('/exercices/12', '/historique', 'PUSH', false)).toBe('onglet');
    expect(sensNavigation('/seance/abc', '/', 'REPLACE', false)).toBe('onglet');
  });

  it('vers un détail : depuis la droite ; chevron vers l’écran parent : depuis la gauche', () => {
    expect(sensNavigation('/exercices', '/exercices/12', 'PUSH', false)).toBe('avant');
    expect(sensNavigation('/', '/seance/abc', 'PUSH', false)).toBe('avant');
    expect(sensNavigation('/exercices/12', '/historique/w1', 'PUSH', false)).toBe('avant');
    expect(sensNavigation('/exercices/12', '/exercices', 'PUSH', false)).toBe('arriere');
    expect(sensNavigation('/historique/w1', '/historique', 'REPLACE', false)).toBe('arriere');
  });

  it('retour par glissement sur iPhone (déjà animé par le téléphone) : aucune animation par-dessus', () => {
    expect(sensNavigation('/exercices/12', '/exercices', 'POP', false)).toBeNull();
  });

  it('retour du navigateur sans animation du téléphone : depuis la gauche', () => {
    expect(sensNavigation('/exercices/12', '/exercices', 'POP', true)).toBe('arriere');
  });

  it('premier écran, ou seuls les filtres changent : rien', () => {
    expect(sensNavigation(null, '/', 'POP', false)).toBeNull();
    expect(sensNavigation('/exercices', '/exercices', 'REPLACE', false)).toBeNull();
  });
});
