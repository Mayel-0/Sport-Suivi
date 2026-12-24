import { describe, expect, it } from 'vitest';
import type { ExerciseStats } from '../api';
import { cranDe, proposer } from './proposition';
import type { LocalExercise } from './store';

const NOW = new Date('2026-12-24T18:00:00Z').getTime();
const stats = (over: Partial<ExerciseStats> = {}): ExerciseStats => ({
  last: { workoutId: 'w0', date: '2026-12-20T18:00:00Z', sets: [{ weightKg: 60, reps: 8 }, { weightKg: 60, reps: 8 }], best: { weightKg: 60, reps: 8 } },
  pr: { weightKg: 62.5, reps: 8, workoutId: 'w0', date: '2026-12-10T18:00:00Z' },
  e1rm: null,
  history: [],
  stepKg: 2.5,
  ...over,
});
const exo = (sets: [number | null, number][], over: Partial<LocalExercise> = {}): LocalExercise => ({
  id: 'we',
  exerciseId: 1,
  name: 'Développé machine',
  kind: 'weighted',
  sets: sets.map(([weightKg, reps], i) => ({ id: `s${i}`, weightKg, reps, isWarmup: false })),
  previous: stats(),
  ...over,
});

describe('charge proposée selon le type de séries', () => {
  it('rien choisi : comme aujourd’hui, la série d’avant', () => {
    expect(proposer(exo([[60, 8]]), null, NOW)).toMatchObject({ values: { weightKg: 60, reps: 8 }, raison: undefined });
  });

  it('1re série : la dernière fois, ou la cible de « Refaire », quel que soit le type', () => {
    expect(proposer(exo([]), 'progressif', NOW).values).toEqual({ weightKg: 60, reps: 8 });
    const target = { weightKg: 62.5, reps: 8, change: '+2,5 kg' };
    expect(proposer(exo([], { target }), 'degressif', NOW).values).toEqual({ weightKg: 62.5, reps: 8 });
  });

  it('progressif : un cran de plus s’il fait 10 % de la charge ou moins', () => {
    const p = proposer(exo([[40, 10]]), 'progressif', NOW);
    expect(p.values).toEqual({ weightKg: 42.5, reps: 10 });
    expect(p.raison).toContain('un cran de plus');
  });

  it('progressif : cran > 10 % de la charge, même charge et une rep de plus', () => {
    const p = proposer(exo([[20, 10]], { previous: stats({ stepKg: 5 }) }), 'progressif', NOW);
    expect(p.values).toEqual({ weightKg: 20, reps: 11 });
    expect(p.raison).toContain('dépasse 10');
  });

  it('progressif ou dégressif sans cran connu : même charge', () => {
    expect(proposer(exo([[40, 10]], { previous: stats({ stepKg: null }) }), 'progressif', NOW).values).toEqual({ weightKg: 40, reps: 10 });
    expect(proposer(exo([[40, 10]], { previous: stats({ stepKg: undefined }) }), 'degressif', NOW).values).toEqual({ weightKg: 40, reps: 10 });
  });

  it('dégressif avec repos : un cran de moins', () => {
    expect(proposer(exo([[40, 10]]), 'degressif', NOW).values).toEqual({ weightKg: 37.5, reps: 10 });
  });

  it('poids du corps : progressif = une rep de plus, dégressif sur le lest jusqu’à « sans lest »', () => {
    expect(proposer(exo([[null, 10]], { kind: 'bodyweight' }), 'progressif', NOW).values).toEqual({ weightKg: null, reps: 11 });
    expect(proposer(exo([[2.5, 8]], { kind: 'bodyweight' }), 'degressif', NOW).values).toEqual({ weightKg: null, reps: 8 });
  });

  it('drop set : seule la 1re partie sert de base', () => {
    const e = exo([]);
    e.sets = [{ id: 's0', weightKg: 18, reps: 8, isWarmup: false, drops: [{ weightKg: 15, reps: 2 }] }];
    expect(proposer({ ...e, previous: stats({ stepKg: 1 }) }, 'constant', NOW).values).toEqual({ weightKg: 18, reps: 8 });
  });
});

describe('R3, séries constantes', () => {
  it('sous 8 reps : conseille un cran de moins, sans changer la charge préremplie', () => {
    const p = proposer(exo([[60, 6]]), 'constant', NOW);
    expect(p.values).toEqual({ weightKg: 60, reps: 6 });
    expect(p.reglage).toBe('Moins de 8 reps\u00a0: baisse à 57,5\u00a0kg pour la suivante.');
  });
  it('au-dessus de 13 reps : un cran de plus ; dans la fourchette : rien', () => {
    expect(proposer(exo([[40, 14]]), 'constant', NOW).reglage).toContain('monte à 42,5');
    expect(proposer(exo([[40, 13]]), 'constant', NOW).reglage).toBeUndefined();
  });
});

describe('R3 selon le profil (ticket 15)', () => {
  it('force, intermédiaire : fourchette 1 à 6', () => {
    const profil = { goal: 'strength', level: 'intermediate' } as const;
    expect(proposer(exo([[100, 5]]), 'constant', NOW, profil).reglage).toBeUndefined();
    expect(proposer(exo([[100, 8]]), 'constant', NOW, profil).reglage).toBe('Plus de 7 reps\u00a0: monte à 102,5\u00a0kg pour la suivante.');
  });
  it('muscle : 6 à 12 ; débutant déclaré : 8 à 12 quel que soit l’objectif', () => {
    expect(proposer(exo([[60, 6]]), 'constant', NOW, { goal: 'muscle' }).reglage).toBeUndefined();
    expect(proposer(exo([[60, 6]]), 'constant', NOW, { goal: 'muscle', level: 'beginner' }).reglage).toContain('Moins de 8 reps');
  });
});

describe('R4, PR à portée', () => {
  it('la proposition dépasse le PR : ligne discrète', () => {
    expect(proposer(exo([[62.5, 8]]), 'progressif', NOW).portee).toBe('Ton PR est à portée\u00a0: 65 kg × 8.');
  });
  it('rien quand la proposition ne bat pas le record du moment', () => {
    expect(proposer(exo([[60, 8]]), 'constant', NOW).portee).toBeUndefined();
  });
  it('jamais après un drop set', () => {
    const e = exo([]);
    e.sets = [{ id: 's0', weightKg: 62.5, reps: 8, isWarmup: false, drops: [{ weightKg: 50, reps: 3 }] }];
    expect(proposer(e, 'progressif', NOW).portee).toBeUndefined();
  });
  it('jamais après 4 semaines sans la machine', () => {
    const old = stats({ last: { ...stats().last!, date: '2026-11-20T18:00:00Z' } });
    expect(proposer(exo([[62.5, 8]], { previous: old }), 'progressif', NOW).portee).toBeUndefined();
  });
  it('jamais en cas de fatigue : même charge, moins de reps que la dernière fois', () => {
    const pr60 = stats({ pr: { weightKg: 60, reps: 8, workoutId: 'w0', date: '2026-12-20T18:00:00Z' } });
    expect(proposer(exo([[60, 8]], { previous: pr60 }), 'progressif', NOW).portee).toContain('62,5 kg × 8');
    expect(proposer(exo([[60, 7]], { previous: pr60 }), 'progressif', NOW).portee).toBeUndefined();
  });
  it('jamais pour un débutant déclaré ; niveau non déclaré ou autre : la ligne reste', () => {
    expect(proposer(exo([[62.5, 8]]), 'progressif', NOW, { level: 'beginner' }).portee).toBeUndefined();
    expect(proposer(exo([[62.5, 8]]), 'progressif', NOW, { level: 'advanced' }).portee).toContain('PR est à portée');
    expect(proposer(exo([[62.5, 8]]), 'progressif', NOW, { level: null }).portee).toContain('PR est à portée');
  });
});

describe('cran de la machine', () => {
  it('celui de la fiche passe avant tout', () => {
    expect(cranDe(exo([[40, 10], [45, 10]], { previous: stats({ stepKg: 5, incrementKg: 1 }) }))).toBe(1);
  });
  it('sinon le plus petit entre l’historique et deux charges différentes de la séance (paliers compris)', () => {
    expect(cranDe(exo([[40, 10], [42.5, 10]], { previous: stats({ stepKg: 5 }) }))).toBe(2.5);
    expect(cranDe(exo([[40, 10]], { previous: stats({ stepKg: null }) }))).toBeNull();
    const e = exo([], { previous: stats({ stepKg: null }) });
    e.sets = [{ id: 's0', weightKg: 18, reps: 8, isWarmup: false, drops: [{ weightKg: 16, reps: 2 }] }];
    expect(cranDe(e)).toBe(2);
  });
  it('inconnu : même charge, la proposition le signale', () => {
    const p = proposer(exo([[40, 10]], { previous: stats({ stepKg: null }) }), 'progressif', NOW);
    expect(p).toMatchObject({ values: { weightKg: 40, reps: 10 }, cranInconnu: true });
  });
});
