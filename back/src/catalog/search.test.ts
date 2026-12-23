import { describe, expect, it } from 'vitest';
import { normalizeSearch, searchText, searchWords } from './search.js';

describe('recherche', () => {
  it('ignore accents, casse et espaces en trop', () => {
    expect(normalizeSearch('  Développé   ÉCARTÉ ')).toBe('developpe ecarte');
  });

  it('indexe le nom français et le nom d’origine', () => {
    expect(searchText('Leg Press', 'Presse à cuisses')).toBe('presse a cuisses leg press');
    expect(searchText('Presse salle de Bordeaux', null)).toBe('presse salle de bordeaux');
  });

  it('découpe en mots et échappe les jokers LIKE', () => {
    expect(searchWords('Presse  100%_x')).toEqual(['presse', '100\\%\\_x']);
    expect(searchWords('   ')).toEqual([]);
  });
});
