import { NOM_COURT } from '../muscles';
import { formatSet } from './format';
import { objectifAtteint, prSetIds } from './records';
import type { LocalWorkout } from './store';

/**
 * Bilan de fin de séance (ticket 14, partie E). Les muscles travaillés sont mis en avant, les
 * autres en gris. Une machine compte 1 pour ses muscles principaux, 0,5 pour ses secondaires
 * (comme R6 du guide), dès qu'une série de travail y est validée.
 */

export const PRINCIPAL = 1;
export const SECONDAIRE = 0.5;
/** Teintes du bilan (--b-1 à --b-4) ; 0 = gris (--m-neutre). */
export const NIVEAU_MAX = 4;

export interface MuscleBilan {
  slug: string;
  nom: string;
  /** Machines où le muscle est principal, puis secondaire. */
  principal: number;
  secondaire: number;
  score: number;
  niveau: number;
}

export interface Trophee {
  machine: string;
  valeur: string;
  type: 'pr' | 'objectif';
}

export interface Bilan {
  muscles: MuscleBilan[];
  /** Muscles du catalogue que la séance n'a pas touchés. */
  oublies: string[];
  /** Machines faites dont les muscles ne sont pas connus sur le téléphone (ajoutées hors ligne). */
  sansMuscles: number;
  machines: number;
  trophees: Trophee[];
}

/** 0,5 et 1 → 1 ; 1,5 et 2 → 2 ; … ; 3,5 et plus → 4. */
export const niveau = (score: number) => (score <= 0 ? 0 : Math.min(NIVEAU_MAX, Math.ceil(score)));

/** Bornes affichées sous chaque teinte de l'échelle. */
export const ECHELLE = ['0', '0,5 à 1', '1,5 à 2', '2,5 à 3', '3,5 et +'] as const;

export function calculerBilan(workout: LocalWorkout): Bilan {
  const faites = workout.exercises.filter((e) => e.sets.some((s) => !s.isWarmup));
  const compte = new Map<string, { principal: number; secondaire: number }>();
  const ajoute = (slug: string, role: 'principal' | 'secondaire') => {
    const c = compte.get(slug) ?? { principal: 0, secondaire: 0 };
    compte.set(slug, { ...c, [role]: c[role] + 1 });
  };
  let sansMuscles = 0;
  for (const e of faites) {
    const m = e.previous?.muscles;
    if (!m) {
      sansMuscles += 1;
      continue;
    }
    m.primary.forEach((slug) => ajoute(slug, 'principal'));
    m.secondary.filter((slug) => !m.primary.includes(slug)).forEach((slug) => ajoute(slug, 'secondaire'));
  }
  const muscles = [...compte.entries()]
    .map(([slug, c]) => {
      const score = c.principal * PRINCIPAL + c.secondaire * SECONDAIRE;
      return { slug, nom: NOM_COURT[slug] ?? slug, ...c, score, niveau: niveau(score) };
    })
    .toSorted((a, b) => b.score - a.score || a.nom.localeCompare(b.nom, 'fr'));
  const oublies = Object.entries(NOM_COURT)
    .filter(([slug]) => !compte.has(slug))
    .map(([, nom]) => nom);

  const trophees = faites.flatMap((e): Trophee[] => {
    const prs = prSetIds(e);
    const pr = e.sets.filter((s) => prs.has(s.id)).at(-1);
    if (pr) return [{ machine: e.name, valeur: formatSet(pr, e.kind), type: 'pr' }];
    const objectif = objectifAtteint(e);
    return objectif ? [{ machine: e.name, valeur: formatSet(objectif, e.kind), type: 'objectif' }] : [];
  });
  return { muscles, oublies, sansMuscles, machines: faites.length, trophees };
}

const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 ? 's' : ''}`;

/** « 2 PR et 1 objectif ». */
export function titreTrophees(trophees: Trophee[]): string {
  const pr = trophees.filter((t) => t.type === 'pr').length;
  const objectifs = trophees.length - pr;
  return [pr && `${pr} PR`, objectifs && pluriel(objectifs, 'objectif')].filter(Boolean).join(' et ');
}

/** « 2 machines en principal, 1 en secondaire ». */
export function detailMuscle({ principal, secondaire }: MuscleBilan): string {
  return [principal && `${pluriel(principal, 'machine')} en principal`, secondaire && `${principal ? secondaire : pluriel(secondaire, 'machine')} en secondaire`]
    .filter(Boolean)
    .join(', ');
}
