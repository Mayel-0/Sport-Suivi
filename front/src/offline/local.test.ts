import { describe, expect, it } from 'vitest';
import type { Exercise, ExerciseStats, Suggestion, WorkoutPage } from '../api';
import type { LocalWorkout } from '../workout/store';
import { historyWith, searchCatalog, statsWith, suggestionWith, viewOf, withPending, withServerData, type OfflineData, type OfflinePack } from './local';

const muscle = (slug: string) => ({ slug, name: slug });
const exo = (id: number, name: string, extra: Partial<Exercise> = {}): Exercise => ({
  id,
  name,
  originalName: null,
  equipment: 'machine',
  equipmentName: 'Machine',
  kind: 'weighted',
  isCustom: false,
  primaryMuscles: [muscle('chest')],
  secondaryMuscles: [],
  portions: [],
  last: null,
  ...extra,
});
const CATALOGUE = [
  exo(1, 'Développé couché', { originalName: 'Barbell Bench Press', equipment: 'barbell' }),
  exo(2, 'Presse à cuisses', { primaryMuscles: [muscle('quads')] }),
  exo(3, 'Tirage vertical', { primaryMuscles: [muscle('lats')], equipment: 'cable' }),
];

const seance = (id: string, startedAt: string, sets: [number, number][], extra: Partial<LocalWorkout> = {}): LocalWorkout => ({
  id,
  startedAt,
  exercises: [{ id: `we-${id}`, exerciseId: 1, name: 'Développé couché', kind: 'weighted', sets: sets.map(([kg, reps], i) => ({ id: `${id}-s${i}`, weightKg: kg, reps, isWarmup: false })) }],
  ...extra,
});

const STATS_1: ExerciseStats = {
  last: { workoutId: 'w0', date: '2026-12-20T18:00:00.000Z', sets: [{ weightKg: 60, reps: 8 }], best: { weightKg: 60, reps: 8 } },
  pr: { workoutId: 'w0', date: '2026-12-20T18:00:00.000Z', weightKg: 60, reps: 8 },
  e1rm: { workoutId: 'w0', date: '2026-12-20T18:00:00.000Z', weightKg: 60, reps: 8, valueKg: 76 },
  history: [{ workoutId: 'w0', date: '2026-12-20T18:00:00.000Z', sets: [{ weightKg: 60, reps: 8 }], best: { weightKg: 60, reps: 8 } }],
  setScheme: 'constant',
};

const split = (slug: 'push' | 'pull' | 'legs' | 'shoulders_abs', name: string): Suggestion => ({
  status: 'suggested',
  split: { slug, name, muscles: [] },
  reason: `Ton choix.`,
  allRecent: false,
  restHours: 48,
  exercises: [],
  splits: [
    { slug: 'push', name: 'Pecs / triceps', lastWorkedAt: '2026-12-20T19:00:00.000Z' },
    { slug: 'pull', name: 'Dos / biceps', lastWorkedAt: '2026-12-22T19:00:00.000Z' },
    { slug: 'legs', name: 'Jambes', lastWorkedAt: '2026-12-21T19:00:00.000Z' },
    { slug: 'shoulders_abs', name: 'Épaules / abdos', lastWorkedAt: '2026-12-23T19:00:00.000Z' },
  ],
});
const RECENT: WorkoutPage = { items: [{ id: 'w0', startedAt: '2026-12-20T18:00:00.000Z', finishedAt: '2026-12-20T19:00:00.000Z', note: null, exerciseCount: 1, split: { slug: 'push', name: 'Pecs / triceps' }, hasPr: false }], total: 1 };
const DATA: OfflineData = {
  muscleGroups: [],
  catalog: CATALOGUE,
  stats: { '1': STATS_1 },
  recent: RECENT,
  details: [],
  saved: [],
  suggestions: { auto: { ...split('push', 'Pecs / triceps'), reason: 'Pas travaillé depuis 5 jours' }, push: split('push', 'Pecs / triceps'), pull: split('pull', 'Dos / biceps'), legs: split('legs', 'Jambes'), shoulders_abs: split('shoulders_abs', 'Épaules / abdos') },
};
const pack = (extra: Partial<OfflinePack> = {}): OfflinePack => ({ owner: 'u1', fetchedAt: 1, data: DATA, pending: [], ...extra });

describe('recherche dans le catalogue du téléphone', () => {
  it('cherche chaque mot sans accents, dans le nom français et le nom d’origine, en gardant l’ordre du serveur', () => {
    expect(searchCatalog(CATALOGUE, { q: 'developpe', muscle: '' }).map((e) => e.id)).toEqual([1]);
    expect(searchCatalog(CATALOGUE, { q: 'bench PRESS', muscle: '' }).map((e) => e.id)).toEqual([1]);
    expect(searchCatalog(CATALOGUE, { q: '', muscle: '' }).map((e) => e.id)).toEqual([1, 2, 3]);
  });

  it('filtre sur le muscle principal (un parmi plusieurs) et le matériel', () => {
    expect(searchCatalog(CATALOGUE, { q: '', muscle: 'lats,traps' }).map((e) => e.id)).toEqual([3]);
    expect(searchCatalog(CATALOGUE, { q: '', muscle: '', equipment: 'barbell' }).map((e) => e.id)).toEqual([1]);
    expect(searchCatalog(CATALOGUE, { q: 'presse', muscle: 'chest' })).toEqual([]);
  });
});

describe('séance terminée sans réseau', () => {
  const nouvelle = { workout: seance('w1', '2026-12-25T18:00:00.000Z', [[62.5, 6], [60, 9]]), finishedAt: '2026-12-25T19:00:00.000Z' };

  it('devient la dernière fois, bat le PR et le 1RM, entre en tête de l’historique', () => {
    const stats = statsWith(STATS_1, nouvelle, 1);
    expect(stats.last).toMatchObject({ workoutId: 'w1', best: { weightKg: 62.5, reps: 6 } });
    expect(stats.pr).toMatchObject({ workoutId: 'w1', weightKg: 62.5, reps: 6 });
    expect(stats.e1rm?.valueKg).toBe(78); // 60 × (1 + 9/30)
    expect(stats.history.map((h) => h.workoutId)).toEqual(['w1', 'w0']);
    expect(stats.setScheme).toBe('constant'); // rien choisi dans la séance : le dernier choix reste
  });

  it('ne compte pas l’échauffement, garde le PR s’il n’est pas battu, ne s’ajoute jamais deux fois', () => {
    const legere = { ...nouvelle, workout: { ...seance('w1', '2026-12-25T18:00:00.000Z', [[50, 8]]), exercises: [{ ...seance('w1', '', [[50, 8]]).exercises[0], sets: [{ id: 'e', weightKg: 100, reps: 1, isWarmup: true }, { id: 's', weightKg: 50, reps: 8, isWarmup: false }] }] } };
    const stats = statsWith(STATS_1, legere, 1);
    expect(stats.pr?.workoutId).toBe('w0');
    expect(stats.last?.best).toEqual({ weightKg: 50, reps: 8 });
    expect(statsWith(stats, legere, 1)).toBe(stats);
  });

  it('première fois sur une machine : stats créées, pas de PR « battu » dans l’historique', () => {
    const stats = statsWith(undefined, nouvelle, 1);
    expect(stats.pr).toMatchObject({ weightKg: 62.5 });
    const page = historyWith(RECENT, [nouvelle], DATA.suggestions);
    expect(page.items[0]).toMatchObject({ id: 'w1', hasPr: false, split: null });
    expect(page.total).toBe(2);
    expect(historyWith(page, [nouvelle], DATA.suggestions)).toBe(page);
  });

  it('PR d’avant la séance battu : signalé dans l’historique ; groupe repris de la proposition acceptée', () => {
    const w = seance('w1', '2026-12-25T18:00:00.000Z', [[62.5, 6]], { title: 'Pecs / triceps' });
    w.exercises = [{ ...w.exercises[0], previous: STATS_1 }];
    const page = historyWith(RECENT, [{ workout: w, finishedAt: '2026-12-25T19:00:00.000Z' }], DATA.suggestions);
    expect(page.items[0]).toMatchObject({ hasPr: true, split: { slug: 'push' } });
  });

  it('la vue reprend tout : stats, liste du catalogue, historique, détail ; le paquet suivant les retire', () => {
    const avec = withPending(pack(), nouvelle);
    const vue = viewOf(avec)!;
    expect(vue.stats['1'].last?.workoutId).toBe('w1');
    expect(vue.catalog[0].last).toEqual({ weightKg: 62.5, reps: 6 });
    expect(vue.recent.items[0].id).toBe('w1');
    expect(vue.details[0]).toMatchObject({ id: 'w1', finishedAt: nouvelle.finishedAt, exercises: [{ exerciseId: 1, sets: [{ weightKg: 62.5 }, { weightKg: 60 }] }] });
    expect(withPending(avec, nouvelle).pending).toHaveLength(1);

    const serveurSansElle = withServerData(avec, DATA, 2);
    expect(serveurSansElle.pending).toHaveLength(1);
    const serveurAvecElle = withServerData(avec, { ...DATA, recent: { items: [{ ...RECENT.items[0], id: 'w1' }], total: 1 } }, 3);
    expect(serveurAvecElle.pending).toEqual([]);
    expect(serveurAvecElle.fetchedAt).toBe(3);
  });
});

describe('proposition recalculée sans réseau', () => {
  const now = Date.parse('2026-12-25T20:00:00.000Z');
  it('après des pecs faits hors ligne, propose un autre groupe et dit pourquoi', () => {
    const pecs = { workout: seance('w1', '2026-12-25T18:00:00.000Z', [[60, 8]], { title: 'Pecs / triceps' }), finishedAt: '2026-12-25T19:00:00.000Z' };
    const s = suggestionWith(DATA, [pecs], now)!;
    expect(s.split?.slug).toBe('legs'); // le plus reposé des groupes de plus de 48 h
    expect(s.reason).toBe('Pas travaillé depuis 4 jours');
    expect(s.splits.find((x) => x.slug === 'push')?.lastWorkedAt).toBe(pecs.finishedAt);
  });

  it('sans séance locale, ou séance libre : la proposition du serveur telle quelle', () => {
    expect(suggestionWith(DATA, [], now)).toBe(DATA.suggestions.auto);
    const libre = { workout: seance('w1', '2026-12-25T18:00:00.000Z', [[60, 8]]), finishedAt: '2026-12-25T19:00:00.000Z' };
    expect(suggestionWith(DATA, [libre], now)).toBe(DATA.suggestions.auto);
  });

  it('tout travaillé il y a moins de 48 h : le dit et propose le plus reposé', () => {
    const tard = Date.parse('2026-12-24T12:00:00.000Z');
    const recent = { ...DATA, suggestions: { ...DATA.suggestions, auto: { ...DATA.suggestions.auto!, splits: DATA.suggestions.auto!.splits.map((x) => ({ ...x, lastWorkedAt: '2026-12-23T19:00:00.000Z' })) } } };
    const pecs = { workout: seance('w1', '2026-12-24T10:00:00.000Z', [[60, 8]], { title: 'Pecs / triceps' }), finishedAt: '2026-12-24T11:00:00.000Z' };
    const s = suggestionWith(recent, [pecs], tard)!;
    expect(s.allRecent).toBe(true);
    expect(s.split?.slug).not.toBe('push');
    expect(s.reason).toMatch(/^Tout a été travaillé il y a moins de 48 h\./);
  });
});
