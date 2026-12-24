import { describe, expect, it } from 'vitest';
import type { MuscleSlug, PortionSlug } from '../catalog/reference.js';
import { chooseExercises, chooseSplit, restText, SPLITS, workoutSplit, type PastExercise, type PastWorkout } from './suggestion.js';

const NOW = new Date('2026-12-22T18:00:00.000Z');
const hoursAgo = (h: number) => new Date(NOW.getTime() - h * 3_600_000);
const daysAgo = (d: number) => hoursAgo(d * 24);

let nextId = 1;
const ex = (muscle: MuscleSlug, name: string = muscle, id = nextId++): PastExercise => ({ exerciseId: id, name, kind: 'weighted', primaryMuscles: [muscle] });
const workout = (finishedAt: Date, ...exercises: PastExercise[]): PastWorkout => ({ finishedAt, exercises });
const split = (slug: string) => SPLITS.find((s) => s.slug === slug)!;

describe('choix du groupe', () => {
  it('après une séance pecs, propose un autre groupe et dit pourquoi', () => {
    const history = [workout(hoursAgo(2), ex('chest'), ex('triceps'))];
    const choice = chooseSplit(history, NOW);
    expect(choice).toMatchObject({ status: 'suggested', split: { slug: 'pull' }, allRecent: false });
    expect(choice.reason).toBe('Pas encore travaillé');
  });

  it('écarte les groupes travaillés il y a moins de 48 h, même s’ils attendent depuis longtemps ailleurs', () => {
    const history = [workout(hoursAgo(47), ex('lats')), workout(daysAgo(3), ex('chest')), workout(daysAgo(6), ex('quads')), workout(daysAgo(8), ex('shoulders'))];
    expect(chooseSplit(history, NOW)).toMatchObject({ split: { slug: 'shoulders_abs' }, reason: 'Pas travaillé depuis 8 jours' });
  });

  it('48 h pile : le groupe redevient proposable', () => {
    const history = [workout(hoursAgo(48), ex('chest')), workout(hoursAgo(20), ex('lats')), workout(hoursAgo(10), ex('quads')), workout(hoursAgo(5), ex('abs'))];
    expect(chooseSplit(history, NOW)).toMatchObject({ split: { slug: 'push' }, allRecent: false });
  });

  it('prend le groupe qui attend depuis le plus de jours', () => {
    const history = [workout(daysAgo(3), ex('chest')), workout(daysAgo(4), ex('quads')), workout(daysAgo(6), ex('lats')), workout(daysAgo(5), ex('abs'))];
    expect(chooseSplit(history, NOW)).toMatchObject({ split: { slug: 'pull' }, reason: 'Pas travaillé depuis 6 jours' });
  });

  it('à égalité de jours, préfère le complément de la dernière séance', () => {
    // Dernière séance : jambes → complément épaules / abdos, à égalité avec pecs (5 jours).
    const history = [workout(daysAgo(2), ex('quads')), workout(daysAgo(3), ex('lats')), workout(daysAgo(5.2), ex('chest')), workout(daysAgo(5.8), ex('shoulders'))];
    expect(chooseSplit(history, NOW)).toMatchObject({
      split: { slug: 'shoulders_abs' },
      reason: 'Pas travaillé depuis 5 jours',
    });
  });

  it('à égalité sans complément parmi les ex aequo, suit l’ordre fixe et ne parle pas de complément', () => {
    // Dernière : pecs (complément dos, travaillé il y a 3 jours) ; jambes et épaules à 6 jours.
    const history = [workout(daysAgo(2), ex('chest')), workout(daysAgo(3), ex('lats')), workout(daysAgo(6.1), ex('shoulders')), workout(daysAgo(6.5), ex('quads'))];
    const choice = chooseSplit(history, NOW);
    expect(choice).toMatchObject({ split: { slug: 'legs' }, reason: 'Pas travaillé depuis 6 jours' });
  });

  it('tout travaillé il y a moins de 48 h : le dit et propose le plus reposé', () => {
    const history = [workout(hoursAgo(3), ex('chest')), workout(hoursAgo(20), ex('lats')), workout(hoursAgo(30), ex('quads')), workout(hoursAgo(40), ex('abs'))];
    expect(chooseSplit(history, NOW)).toMatchObject({
      status: 'suggested',
      split: { slug: 'shoulders_abs' },
      allRecent: true,
      reason: 'Tout a été travaillé il y a moins de 48 h. Travaillé il y a 40 h, le plus reposé.',
    });
  });

  it('sans historique, l’utilisateur choisit son groupe', () => {
    expect(chooseSplit([], NOW)).toMatchObject({ status: 'choose', splits: SPLITS.map((s) => ({ slug: s.slug, lastWorkedAt: null })) });
  });

  it('séances sans exercice classable (étirements, cardio) : comme sans historique', () => {
    expect(chooseSplit([workout(daysAgo(1))], NOW).status).toBe('choose');
  });

  it('le groupe choisi par l’utilisateur l’emporte, même travaillé hier', () => {
    const history = [workout(hoursAgo(20), ex('quads'))];
    expect(chooseSplit(history, NOW, 48, 'legs')).toMatchObject({ status: 'suggested', split: { slug: 'legs' }, reason: 'Ton choix. Travaillé il y a 20 h' });
    expect(chooseSplit([], NOW, 48, 'push')).toMatchObject({ status: 'suggested', split: { slug: 'push' } });
  });

  it('le délai de repos est réglable', () => {
    const history = [workout(hoursAgo(30), ex('chest')), workout(hoursAgo(10), ex('lats')), workout(hoursAgo(5), ex('quads')), workout(hoursAgo(2), ex('abs'))];
    expect(chooseSplit(history, NOW, 24)).toMatchObject({ split: { slug: 'push' }, allRecent: false });
    expect(chooseSplit(history, NOW, 48)).toMatchObject({ split: { slug: 'push' }, allRecent: true });
  });

  it('un exercice compte par son muscle principal ; la date est celle de la séance la plus récente', () => {
    const history = [workout(daysAgo(3), ex('biceps')), workout(daysAgo(10), ex('lats'))];
    expect(chooseSplit(history, NOW).splits.find((s) => s.slug === 'pull')!.lastWorkedAt).toEqual(daysAgo(3));
  });
});

describe('type d’une séance', () => {
  it('le groupe le plus représenté, à égalité celui du premier exercice', () => {
    expect(workoutSplit(workout(NOW, ex('lats'), ex('chest'), ex('triceps')))?.slug).toBe('push');
    expect(workoutSplit(workout(NOW, ex('lats'), ex('chest')))?.slug).toBe('pull');
    expect(workoutSplit(workout(NOW))).toBeNull();
  });
});

describe('texte de repos', () => {
  it('heures sous le délai, jours au-delà, accord du pluriel', () => {
    expect(restText(hoursAgo(5.9), NOW, 48)).toBe('travaillé il y a 5 h');
    expect(restText(hoursAgo(50), NOW, 48)).toBe('pas travaillé depuis 2 jours');
    expect(restText(hoursAgo(30), NOW, 12)).toBe('pas travaillé depuis 1 jour');
    expect(restText(null, NOW, 48)).toBe('pas encore travaillé');
    // Horloge du téléphone en avance : jamais de durée négative.
    expect(restText(hoursAgo(-2), NOW, 48)).toBe('travaillé il y a 0 h');
  });
});

describe('exercices proposés', () => {
  const pecDeck = ex('chest', 'Pec deck', 100);
  const dips = ex('triceps', 'Dips', 101);
  const curl = ex('biceps', 'Curl', 102);

  it('commence par les exercices déjà faits, les plus fréquents puis les plus récents', () => {
    const bench = ex('chest', 'Développé couché', 103);
    const history = [workout(daysAgo(1), dips, curl), workout(daysAgo(3), pecDeck, bench), workout(daysAgo(5), bench)];
    const catalog = { chest: [ex('chest', 'Pompes', 200)], triceps: [ex('triceps', 'Extension poulie', 201)] };
    const picked = chooseExercises(split('push'), history, catalog);
    expect(picked.map((p) => p.name)).toEqual(['Développé couché', 'Dips', 'Pec deck', 'Pompes', 'Extension poulie']);
    expect(picked.map((p) => p.alreadyDone)).toEqual([true, true, true, false, false]);
  });

  it('complète par le catalogue jusqu’à 6 : d’abord le muscle manquant (triceps), puis en alternant, sans doublon', () => {
    const catalog = {
      chest: [pecDeck, ex('chest', 'Pompes', 200), ex('chest', 'Écarté', 202)],
      triceps: [dips, ex('triceps', 'Extension poulie', 201)],
    };
    const picked = chooseExercises(split('push'), [workout(daysAgo(4), pecDeck)], catalog);
    expect(picked.map((p) => p.name)).toEqual(['Pec deck', 'Dips', 'Pompes', 'Extension poulie', 'Écarté']);
  });

  it('complète en variant les faisceaux : abdos d’abord (muscle manquant), puis épaule milieu et arrière après un développé (épaule avant)', () => {
    const withPortions = (e: PastExercise, ...portions: PortionSlug[]): PastExercise => ({ ...e, portions });
    const press = withPortions(ex('shoulders', 'Développé épaules', 500), 'shoulders_front');
    const catalog = {
      shoulders: [
        withPortions(ex('shoulders', 'Développé Arnold', 501), 'shoulders_front', 'shoulders_side'),
        withPortions(ex('shoulders', 'Presse à épaules', 502), 'shoulders_front'),
        withPortions(ex('shoulders', 'Oiseau', 503), 'shoulders_rear'),
      ],
      abs: [ex('abs', 'Crunch', 504), ex('abs', 'Gainage', 505)],
    };
    const picked = chooseExercises(split('shoulders_abs'), [workout(daysAgo(4), press)], catalog);
    expect(picked.map((p) => p.name)).toEqual(['Développé épaules', 'Crunch', 'Développé Arnold', 'Oiseau', 'Presse à épaules', 'Gainage']);
    // Raison courte par choix.
    expect(picked.map((p) => p.why)).toEqual(['Faite 1 fois · Épaule avant', 'Abdominaux', 'Épaule milieu', 'Épaule arrière', 'Pour compléter', 'Pour compléter']);
  });

  it('trois développés épaules déjà faits : l’élévation latérale passe avant les deux autres', () => {
    const w = (e: PastExercise, ...portions: PortionSlug[]): PastExercise => ({ ...e, portions });
    const dev = w(ex('shoulders', 'Développé épaules', 600), 'shoulders_front');
    const arnold = w(ex('shoulders', 'Développé Arnold', 601), 'shoulders_front');
    const presse = w(ex('shoulders', 'Presse à épaules', 602), 'shoulders_front');
    const laterales = w(ex('shoulders', 'Élévations latérales', 603), 'shoulders_side');
    const history = [workout(daysAgo(4), dev, arnold, presse), workout(daysAgo(8), dev, arnold, presse), workout(daysAgo(12), laterales)];
    const picked = chooseExercises(split('shoulders_abs'), history, { shoulders: [w(ex('shoulders', 'Oiseau', 604), 'shoulders_rear')] });
    expect(picked.slice(0, 3).map((p) => p.name)).toEqual(['Développé épaules', 'Élévations latérales', 'Oiseau']);
    expect(picked[1].why).toBe('Faite 1 fois · Épaule milieu');
  });

  it('au plus 6 exercices déjà faits', () => {
    const many = Array.from({ length: 8 }, (_, i) => ex('quads', `Q${i}`, 300 + i));
    expect(chooseExercises(split('legs'), [workout(daysAgo(3), ...many)], {})).toHaveLength(6);
  });

  it('catalogue trop court : propose ce qui existe, sans boucler', () => {
    expect(chooseExercises(split('shoulders_abs'), [], { abs: [ex('abs', 'Crunch', 400)] }).map((p) => p.name)).toEqual(['Crunch']);
    expect(chooseExercises(split('shoulders_abs'), [], {})).toEqual([]);
  });
});
