import { useId, useState, type FormEvent, type ReactNode } from 'react';
import { Link } from 'react-router';
import { Alerte } from '../ui/Alerte';
import { Bas } from '../ui/Bas';
import { addSet } from './actions';
import { formatSerie, formatSet } from './format';
import { proposer, type ProfilSeance } from './proposition';
import { sameSetLastTime } from './records';
import { ecrireNombre, lireNombre, Reglage } from './Reglage';
import type { LocalExercise } from './store';
import type { SetScheme } from '../api';
import { Icon } from '../ui/Icon';
import { TYPES } from './TypeSeries';

const REPS_MAX = 1000;
const WEIGHT_MAX_KG = 1000;
/** Deux appuis sur Valider plus proches que ça = rebond du doigt, une seule série. */
export const REBOND_MS = 500;

// Heure de la dernière série validée, par exercice. Hors du composant : le formulaire est
// remonté (key) après chaque série, un état local serait perdu entre les deux appuis.
const derniereValidation = new Map<string, number>();

/** Note l'appui et dit s'il compte. Renvoie de quoi l'oublier si l'écriture échoue. */
function appuiCompte(exerciseId: string): (() => void) | null {
  const now = Date.now();
  const previous = derniereValidation.get(exerciseId);
  if (previous !== undefined && now - previous < REBOND_MS) return null;
  derniereValidation.set(exerciseId, now);
  return () => {
    if (derniereValidation.get(exerciseId) === now) derniereValidation.delete(exerciseId);
  };
}

/**
 * Valeurs saisies valides ? Renvoie la série arrondie au centième, sinon null. Au poids du
 * corps, le poids est un lest facultatif : vide ou 0 = sans lest (null).
 */
export function validSet(bodyweight: boolean, weight: string, reps: string) {
  const lest = bodyweight && (weight.trim() === '' || lireNombre(weight) === 0);
  const weightKg = lest ? null : lireNombre(weight);
  const repsCount = lireNombre(reps);
  const ok =
    Number.isInteger(repsCount) &&
    repsCount >= 1 &&
    repsCount <= REPS_MAX &&
    (weightKg === null || (Number.isFinite(weightKg) && weightKg >= 0 && weightKg <= WEIGHT_MAX_KG));
  return ok ? { weightKg: weightKg === null ? null : Math.round(weightKg * 100) / 100, reps: repsCount } : null;
}

interface SetFormProps {
  exercise: LocalExercise;
  /** Contenu entre la saisie et le bouton du bas (exercice suivant, ajout). */
  children?: ReactNode;
  /** Type de séries choisi (null = aucun) : il règle la charge proposée. */
  scheme?: SetScheme | null;
  /** Objectif et niveau du profil : règlent R3 et R4 (ticket 15). */
  profil?: ProfilSeance;
  /** Après la 1re série : le type en bascule à côté de « Série n », qui rouvre le choix. */
  onChangerType?: () => void;
}

/**
 * Saisie d'une série, préremplie (série précédente, sinon la dernière fois) : une série
 * identique se valide en un seul geste. Le bouton du bas affiche ce qu'il enregistre.
 */
export function SetForm({ exercise, children, scheme, profil, onChangerType }: SetFormProps) {
  const id = useId();
  // Proposition calculée une fois : le formulaire est remonté (key) après chaque série.
  const [proposition] = useState(() => proposer(exercise, scheme ?? null, Date.now(), profil ?? null));
  const defaults = proposition.values;
  const bodyweight = exercise.kind === 'bodyweight';
  const [weight, setWeight] = useState(defaults?.weightKg != null ? ecrireNombre(defaults.weightKg) : '');
  const [reps, setReps] = useState(defaults ? String(defaults.reps) : '');
  const [isWarmup, setIsWarmup] = useState(false);
  // Un second appui à moins de REBOND_MS de la série précédente est ignoré (rebond) ; au-delà,
  // chaque appui compte. Le bouton n'est jamais grisé, la ligne apparaît dès le premier appui.
  const [saveFailed, setSaveFailed] = useState(false);

  const set = validSet(bodyweight, weight, reps);
  const rank = exercise.sets.filter((s) => !s.isWarmup).length + 1;
  const lastTime = isWarmup ? null : sameSetLastTime(exercise, rank);
  const title = isWarmup ? 'Échauffement' : `Série ${rank}`;

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!set) return;
    const oublier = appuiCompte(exercise.id);
    if (!oublier) return; // rebond du doigt : la série est déjà là
    setSaveFailed(false);
    // Écriture sur le téléphone refusée (stockage plein, navigation privée…) : rien n'est
    // enregistré, on le dit et on laisse revalider tout de suite.
    addSet(exercise.id, { ...set, isWarmup }).catch(() => {
      oublier();
      setSaveFailed(true);
    });
  };

  return (
    <form id={`${id}-form`} onSubmit={onSubmit} className="saisie-form" aria-label={`Nouvelle série : ${exercise.name}`}>
      <section className="saisie" aria-labelledby={`${id}-titre`}>
        <div className="saisie__tete">
          <h2 id={`${id}-titre`}>{title}</h2>
          <div className="saisie__bascules">
            {onChangerType && (
              <button className="bascule" type="button" onClick={onChangerType} aria-label={`Type de séries : ${scheme ? TYPES[scheme] : 'aucun'}, changer`}>
                {scheme ? (
                  <>
                    <Icon name={scheme} />
                    {TYPES[scheme]}
                  </>
                ) : (
                  'Type'
                )}
              </button>
            )}
            <button className="bascule" type="button" aria-pressed={isWarmup} onClick={() => setIsWarmup(!isWarmup)}>
              Échauffement
            </button>
          </div>
        </div>
        <div className="saisie__champs">
          <Reglage unite={bodyweight ? 'lest' : 'kg'} valeur={weight} onChange={setWeight} decritPar={lastTime ? `${id}-avant` : undefined} />
          <Reglage unite="reps" valeur={reps} onChange={setReps} decritPar={lastTime ? `${id}-avant` : undefined} />
        </div>
        {proposition.portee && !isWarmup && (
          <p className="portee">
            <Icon name="etoile" />
            <span>{proposition.portee}</span>
          </p>
        )}
        {proposition.raison && !isWarmup && defaults && (
          <p className="saisie__avant">
            Proposé&nbsp;: <b>{formatSet(defaults, exercise.kind)}</b>, {proposition.raison}.
            {proposition.cranInconnu && (
              <>
                {' '}
                <Link to={`/exercices/${exercise.exerciseId}`}>Régler le cran sur la fiche</Link>
              </>
            )}
          </p>
        )}
        {proposition.reglage && !isWarmup && <p className="saisie__avant">{proposition.reglage}</p>}
        {exercise.target && rank === 1 && !isWarmup && (
          <p className="saisie__avant">
            Visé&nbsp;: <b>{formatSet(exercise.target, exercise.kind)}</b>
            {exercise.target.change === 'pareil' ? ', comme la dernière fois' : `, ${exercise.target.change}`}
          </p>
        )}
        {lastTime && (
          <p className="saisie__avant" id={`${id}-avant`}>
            {title} la dernière fois&nbsp;: <b>{formatSerie(lastTime, exercise.kind)}</b>
          </p>
        )}
        {saveFailed && (
          <Alerte bloc>
            <strong>Série non enregistrée sur le téléphone.</strong> Vérifie l’espace libre puis valide à nouveau.
          </Alerte>
        )}
      </section>
      {children}
      <Bas
        nav={false}
        action={
          <button type="submit" className="btn btn--action valider" disabled={!set}>
            {set ? (
              <>
                Valider <small>{formatSet(set, exercise.kind)}</small>
              </>
            ) : (
              'Valider la série'
            )}
          </button>
        }
      />
    </form>
  );
}
