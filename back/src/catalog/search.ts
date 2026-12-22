/** Minuscules sans accents : « Développé » et « developpe » se retrouvent. */
export const normalizeSearch = (text: string): string =>
  text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim();

/** Texte indexé d'un exercice : nom français et nom d'origine, pour chercher dans les deux langues. */
export const searchText = (name: string, nameFr?: string | null): string =>
  normalizeSearch([nameFr, name].filter(Boolean).join(' '));

/** Mots de la recherche, échappés pour LIKE (% et _ cherchés tels quels). */
export const searchWords = (query: string): string[] =>
  normalizeSearch(query)
    .split(' ')
    .filter(Boolean)
    .map((word) => word.replace(/[\\%_]/g, '\\$&'));
