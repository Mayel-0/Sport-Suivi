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

/** Catalogue courant, mêmes muscles et faisceaux que l'import revu (ticket 11). */
type Row = [source: string, name: string, muscles: MuscleSlug[], portions?: PortionSlug[]];
const CATALOGUE: Row[] = [
  ['Wide-Grip_Lat_Pulldown', 'Tirage vertical prise large', ['lats'], ['back_width']],
  ['Close-Grip_Front_Lat_Pulldown', 'Tirage vertical prise serrée', ['lats'], ['back_width']],
  ['Seated_Cable_Rows', 'Tirage horizontal à la poulie', ['lats', 'traps'], ['back_thickness']],
  ['Leverage_Iso_Row', 'Rowing machine', ['lats', 'traps'], ['back_thickness']],
  ['Machine_Bicep_Curl', 'Machine à biceps', ['biceps']],
  ['Cable_Hammer_Curls_-_Rope_Attachment', 'Curl marteau à la poulie', ['biceps']],
  ['Hammer_Curls', 'Curl marteau', ['biceps']],
  ['Face_Pull', 'Face pull', ['shoulders', 'traps'], ['shoulders_rear', 'back_thickness']],
  ['Reverse_Machine_Flyes', 'Pec deck inversé', ['shoulders'], ['shoulders_rear']],
  ['Machine_Bench_Press', 'Presse à pectoraux', ['chest'], ['chest_middle']],
  ['Incline_Dumbbell_Press', 'Développé incliné aux haltères', ['chest'], ['chest_upper']],
  ['Triceps_Pushdown', 'Extension triceps poulie haute', ['triceps']],
  ['Cable_Rope_Overhead_Triceps_Extension', 'Extension triceps au-dessus de la tête', ['triceps']],
  ['Butterfly', 'Pec deck', ['chest'], ['chest_middle']],
  ['Cable_Chest_Press', 'Développé à la poulie', ['chest'], ['chest_middle']],
  ['Leg_Press', 'Presse à cuisses', ['quads']],
  ['Seated_Leg_Curl', 'Leg curl assis', ['hamstrings']],
  ['Barbell_Hip_Thrust', 'Hip thrust', ['glutes']],
  ['Seated_Calf_Raise', 'Mollets assis', ['calves']],
  ['Leg_Extensions', 'Leg extension', ['quads']],
  ['Thigh_Adductor', 'Machine à adducteurs', ['adductors']],
  ['Machine_Shoulder_Military_Press', 'Presse à épaules', ['shoulders'], ['shoulders_front']],
  ['Arnold_Dumbbell_Press', 'Développé Arnold', ['shoulders'], ['shoulders_front', 'shoulders_side']],
  ['Cable_Seated_Lateral_Raise', 'Élévations latérales poulie', ['shoulders'], ['shoulders_side']],
  ['Side_Lateral_Raise', 'Élévations latérales haltères', ['shoulders'], ['shoulders_side']],
  ['Cable_Crunch', 'Crunch poulie', ['abs']],
  ['Crunches', 'Crunch', ['abs']],
  ['Palms-Down_Wrist_Curl_Over_A_Bench', 'Extension des poignets', ['forearms']],
  ['Hyperextensions_Back_Extensions', 'Extensions lombaires', ['lower_back']],
];
const BY_SOURCE = new Map<string, PastExercise>(
  CATALOGUE.map(([sourceId, name, primaryMuscles, portions = []], i) => [sourceId, { exerciseId: 1000 + i, sourceId, name, kind: 'weighted', primaryMuscles, portions }]),
);
const cat = (name: string) => [...BY_SOURCE.values()].find((e) => e.name === name)!;
const names = (picked: { name: string }[]) => picked.map((p) => p.name);

describe('exercices proposés : une place après l’autre (places.ts)', () => {
  const NEUF: Record<string, string[]> = {
    pull: ['Tirage vertical prise large', 'Tirage horizontal à la poulie', 'Machine à biceps', 'Tirage vertical prise serrée', 'Face pull', 'Curl marteau à la poulie'],
    push: ['Presse à pectoraux', 'Développé incliné aux haltères', 'Extension triceps poulie haute', 'Pec deck', 'Extension triceps au-dessus de la tête', 'Développé à la poulie'],
    legs: ['Presse à cuisses', 'Leg curl assis', 'Hip thrust', 'Mollets assis', 'Leg extension', 'Machine à adducteurs'],
    shoulders_abs: ['Presse à épaules', 'Élévations latérales poulie', 'Crunch poulie', 'Pec deck inversé', 'Crunch', 'Élévations latérales haltères'],
  };

  for (const [slug, expected] of Object.entries(NEUF)) {
    it(`compte neuf, ${split(slug).name} : 3, 4, 5 et 6 machines`, () => {
      const picked = chooseExercises(split(slug), [], BY_SOURCE);
      // L'accueil garde les n premières : chaque début de liste doit déjà être une séance complète.
      for (const n of [3, 4, 5, 6]) expect(names(picked.slice(0, n))).toEqual(expected.slice(0, n));
      expect(picked.every((p) => !p.alreadyDone)).toBe(true);
    });
  }

  it('compte neuf : jamais d’avant-bras ni de lombaires, épaule milieu dès 3 machines en Épaules / abdos', () => {
    const all = Object.keys(NEUF).flatMap((slug) => names(chooseExercises(split(slug), [], BY_SOURCE)));
    expect(all).not.toContain('Extension des poignets');
    expect(all).not.toContain('Extensions lombaires');
    expect(chooseExercises(split('shoulders_abs'), [], BY_SOURCE).slice(0, 3).map((p) => p.why)).toEqual(['Développé épaules', 'Épaule milieu', 'Abdominaux']);
  });

  it('avec historique, Dos / biceps : chaque place prend d’abord ce qu’il fait déjà ; avant-bras seulement s’il en fait', () => {
    const tirage: PastExercise = { exerciseId: 1, name: 'Tirage Bordeaux', kind: 'weighted', sourceId: null, primaryMuscles: ['lats'] }; // machine perso
    const rowing = cat('Rowing machine');
    const curl = cat('Curl marteau');
    const poignets = cat('Extension des poignets');
    const history = [workout(daysAgo(3), tirage, rowing, curl, poignets), workout(daysAgo(10), tirage, rowing, curl), workout(daysAgo(17), rowing)];
    const picked = chooseExercises(split('pull'), history, BY_SOURCE);
    const expected = ['Tirage Bordeaux', 'Rowing machine', 'Curl marteau', 'Tirage vertical prise serrée', 'Face pull', 'Extension des poignets'];
    for (const n of [3, 4, 5, 6]) expect(names(picked.slice(0, n))).toEqual(expected.slice(0, n));
    expect(picked.map((p) => p.why)).toEqual([
      'Dos en largeur · faite 2 fois',
      'Dos en épaisseur · faite 3 fois',
      'Biceps · faite 2 fois',
      'Dos, autre prise',
      'Épaule arrière ou trapèzes',
      'Déjà dans tes séances · faite 1 fois',
    ]);
    expect(picked.map((p) => p.alreadyDone)).toEqual([true, true, true, false, false, true]);
  });

  it('avec historique, Pecs / triceps : le développé fait passe en premier, l’écarté fait prend sa place', () => {
    const history = [workout(daysAgo(4), cat('Pec deck'), cat('Développé à la poulie')), workout(daysAgo(9), cat('Développé à la poulie'))];
    const picked = chooseExercises(split('push'), history, BY_SOURCE);
    for (const n of [3, 4, 5, 6]) {
      expect(names(picked.slice(0, n))).toEqual(['Développé à la poulie', 'Développé incliné aux haltères', 'Extension triceps poulie haute', 'Pec deck', 'Extension triceps au-dessus de la tête', 'Presse à pectoraux'].slice(0, n));
    }
  });

  it('avec historique, Jambes : leg extension faite ne remplace pas la presse (polyarticulaire d’abord)', () => {
    const history = [workout(daysAgo(5), cat('Leg extension'), cat('Leg curl assis')), workout(daysAgo(12), cat('Leg extension'))];
    const picked = chooseExercises(split('legs'), history, BY_SOURCE);
    for (const n of [3, 4, 5, 6]) expect(names(picked.slice(0, n))).toEqual(['Presse à cuisses', 'Leg curl assis', 'Hip thrust', 'Mollets assis', 'Leg extension', 'Machine à adducteurs'].slice(0, n));
    expect(picked[1].why).toBe('Ischios · faite 1 fois');
    expect(picked[4].why).toBe('Quadriceps · faite 2 fois');
  });

  it('avec historique, Épaules / abdos : deux développés faits, l’épaule milieu garde sa place', () => {
    const history = [workout(daysAgo(4), cat('Presse à épaules'), cat('Développé Arnold'), cat('Crunch')), workout(daysAgo(11), cat('Presse à épaules'), cat('Développé Arnold'))];
    const picked = chooseExercises(split('shoulders_abs'), history, BY_SOURCE);
    for (const n of [3, 4, 5, 6]) expect(names(picked.slice(0, n))).toEqual(['Presse à épaules', 'Élévations latérales poulie', 'Crunch', 'Pec deck inversé', 'Crunch poulie', 'Élévations latérales haltères'].slice(0, n));
    // Le second développé fait n'est pas reproposé d'office : 6 places, 6 machines.
    expect(names(picked)).not.toContain('Développé Arnold');
  });

  it('catalogue incomplet : les places sans candidat sont sautées, puis les exercices faits complètent', () => {
    const extra = ex('quads', 'Squat perso');
    const picked = chooseExercises(split('legs'), [workout(daysAgo(3), extra)], new Map());
    expect(names(picked)).toEqual(['Squat perso']);
    expect(chooseExercises(split('legs'), [], new Map())).toEqual([]);
  });
});
