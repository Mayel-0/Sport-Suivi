import { debutantDeclare, fourchetteDe, type Fourchette } from '../account/profil';
import type { Me, SetScheme, SetValues } from '../api';
import { formatKg, formatSet } from './format';
import { isBetter, nextSetDefaults } from './records';
import type { LocalExercise } from './store';

/**
 * Charge proposée pour la série suivante (ticket 14, partie B). Toutes les valeurs viennent de
 * docs/entrainement/guide.md ; sans règle applicable, la proposition reste celle d'avant (série
 * précédente, sinon la cible de « Refaire », sinon la dernière fois). Rien ne change sans le dire :
 * chaque proposition porte la phrase qui dit d'où elle vient.
 */

/** Au-delà de 10 % de la charge, un cran est trop gros : une répétition de plus à la place (R2, ACSM-2009). */
const CRAN_MAX_PART = 0.1;
/** Réponses du profil qui règlent la proposition : objectif et niveau (R1, R4). */
export type ProfilSeance = Partial<Pick<Me, 'goal' | 'level'>> | null;
/** Reprise : 4 semaines sans séance, pas de PR visé (R4, R5 ; seuil validé par Maël). */
export const REPRISE_JOURS = 28;
const JOUR_MS = 86_400_000;

export interface Proposition {
  values: SetValues | null;
  /** D'où vient la valeur (type de séries choisi). */
  raison?: string;
  /** Le type demandait un cran, inconnu : la phrase renvoie vers la fiche (rien n'est bloqué). */
  cranInconnu?: boolean;
  /** R3 : réglage conseillé, jamais appliqué tout seul. */
  reglage?: string;
  /** R4 : PR à portée, ligne discrète. */
  portee?: string;
}

/** Plus petit écart entre deux charges différentes de la séance en cours (paliers de drop set compris). */
function ecartDuJour(sets: LocalExercise['sets']): number | null {
  const charges = [...new Set(sets.flatMap((s) => [s.weightKg, ...(s.drops ?? []).map((d) => d.weightKg)]).filter((w): w is number => !!w && w > 0))].toSorted((a, b) => a - b);
  const ecarts = charges.slice(1).map((w, i) => Math.round((w - charges[i]) * 100) / 100);
  return ecarts.length ? Math.min(...ecarts) : null;
}

/**
 * Cran de la machine : celui réglé sur la fiche, sinon le plus petit écart connu, entre l'historique
 * et la séance en cours (deux charges différentes suffisent). null : inconnu.
 */
export function cranDe({ previous, sets }: LocalExercise): number | null {
  if (previous?.incrementKg) return previous.incrementKg;
  const connus = [previous?.stepKg, ecartDuJour(sets)].filter((c): c is number => !!c && c > 0);
  return connus.length ? Math.min(...connus) : null;
}

const kg = (n: number) => formatKg(Math.round(n * 100) / 100).replace(' ', '\u00a0');
const arrondi = (n: number) => Math.round(n * 100) / 100;

const CRAN_INCONNU = (type: string) => `même charge, cran de la machine pas encore connu (${type})`;

/** Série suivante selon le type choisi, à partir de la dernière série de travail (1er palier seulement). */
function selonType(scheme: SetScheme, last: SetValues, kind: LocalExercise['kind'], cran: number | null): { values: SetValues; raison: string } {
  const w = last.weightKg ?? 0;
  const lest = kind === 'bodyweight';
  if (scheme === 'constant') return { values: last, raison: 'même charge que la série d’avant (constant)' };
  if (scheme === 'progressif') {
    if (lest || w <= 0) return { values: { ...last, reps: last.reps + 1 }, raison: 'une répétition de plus (progressif)' };
    if (!cran) return { values: last, raison: CRAN_INCONNU('progressif') };
    if (cran <= w * CRAN_MAX_PART) return { values: { ...last, weightKg: arrondi(w + cran) }, raison: `un cran de plus, ${kg(cran)} (progressif)` };
    return { values: { ...last, reps: last.reps + 1 }, raison: `même charge et une répétition de plus : un cran de ${kg(cran)} dépasse 10\u00a0% de la charge (progressif)` };
  }
  // Dégressif avec repos : un cran de moins.
  if (w <= 0) return { values: last, raison: 'rien à baisser (dégressif)' };
  if (!cran) return { values: last, raison: CRAN_INCONNU('dégressif') };
  const moins = Math.max(0, arrondi(w - cran));
  return { values: { ...last, weightKg: lest && moins === 0 ? null : moins }, raison: `un cran de moins, ${kg(cran)} (dégressif)` };
}

/** R3, séries constantes : la série sort de la fourchette, on conseille un cran (Helms-2016, ACSM-2009). */
function reglageR3(last: SetValues, cran: number | null, { bas, haut }: Fourchette): string | undefined {
  const w = last.weightKg ?? 0;
  if (!cran || w <= 0) return undefined;
  if (last.reps < bas) return `Moins de ${bas} reps\u00a0: baisse à ${kg(Math.max(0, w - cran))} pour la suivante.`;
  if (last.reps > haut + 1) return `Plus de ${haut + 1} reps\u00a0: monte à ${kg(w + cran)} pour la suivante.`;
  return undefined;
}

/** Fatigue au sens du guide (section 3) : même machine, même charge, moins de répétitions que la dernière fois. */
function fatigue({ sets, previous }: LocalExercise): boolean {
  const before = previous?.last?.sets ?? [];
  return sets
    .filter((s) => !s.isWarmup)
    .some((s, i) => before[i] && before[i].weightKg === s.weightKg && s.reps < before[i].reps);
}

/** R4 : la proposition dépasse le record du moment, hors drop set, reprise, fatigue et débutant déclaré. */
function porteeR4(exercise: LocalExercise, values: SetValues, now: number, profil: ProfilSeance): string | undefined {
  const { previous, sets, kind } = exercise;
  if (!previous?.pr || debutantDeclare(profil)) return undefined;
  const work = sets.filter((s) => !s.isWarmup);
  if (work.at(-1)?.drops?.length) return undefined;
  if (previous.last && now - new Date(previous.last.date).getTime() >= REPRISE_JOURS * JOUR_MS) return undefined;
  if (fatigue(exercise)) return undefined;
  const record = work.reduce<SetValues>((best, s) => (isBetter(kind, s, best) ? s : best), previous.pr);
  if (!isBetter(kind, values, record)) return undefined;
  return `Ton PR est à portée\u00a0: ${formatSet(values, kind)}.`;
}

export function proposer(exercise: LocalExercise, scheme: SetScheme | null, now = Date.now(), profil: ProfilSeance = null): Proposition {
  const last = exercise.sets.filter((s) => !s.isWarmup).at(-1);
  const cran = cranDe(exercise);
  let values = nextSetDefaults(exercise);
  let raison: string | undefined;
  let reglage: string | undefined;
  // Le type commande à partir de la 2e série ; la 1re reste la cible de « Refaire » ou la dernière fois.
  if (last && scheme) {
    const base = { weightKg: last.weightKg, reps: last.reps };
    ({ values, raison } = selonType(scheme, base, exercise.kind, cran));
    if (scheme === 'constant') reglage = reglageR3(base, cran, fourchetteDe(profil));
  }
  const cranInconnu = !!raison && raison.startsWith('même charge, cran');
  return { values, raison, cranInconnu, reglage, portee: values ? porteeR4(exercise, values, now, profil) : undefined };
}
