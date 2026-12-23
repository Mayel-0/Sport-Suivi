import { useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Alerte } from '../ui/Alerte';
import { Bas } from '../ui/Bas';
import { addSet } from './actions';
import { formatSet } from './format';
import { nextSetDefaults, sameSetLastTime } from './records';
import { ecrireNombre, lireNombre, Reglage } from './Reglage';
import type { LocalExercise } from './store';

const REPS_MAX = 1000;
const WEIGHT_MAX_KG = 1000;

/** Valeurs saisies valides ? Renvoie la série arrondie au centième, sinon null. */
export function validSet(bodyweight: boolean, weight: string, reps: string) {
  const weightKg = bodyweight ? null : lireNombre(weight);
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
}

/**
 * Saisie d'une série, préremplie (série précédente, sinon la dernière fois) : une série
 * identique se valide en un seul geste. Le bouton du bas affiche ce qu'il enregistre.
 */
export function SetForm({ exercise, children }: SetFormProps) {
  const id = useId();
  const defaults = nextSetDefaults(exercise);
  const bodyweight = exercise.kind === 'bodyweight';
  const [weight, setWeight] = useState(defaults?.weightKg != null ? ecrireNombre(defaults.weightKg) : '');
  const [reps, setReps] = useState(defaults ? String(defaults.reps) : '');
  const [isWarmup, setIsWarmup] = useState(false);
  // Une série par formulaire : un double appui ne l'enregistre pas deux fois. Le formulaire
  // est remonté (key) dès que la série est enregistrée, prêt pour la suivante.
  const submitted = useRef(false);
  const [saveFailed, setSaveFailed] = useState(false);

  const set = validSet(bodyweight, weight, reps);
  const rank = exercise.sets.filter((s) => !s.isWarmup).length + 1;
  const lastTime = isWarmup ? null : sameSetLastTime(exercise, rank);
  const title = isWarmup ? 'Échauffement' : `Série ${rank}`;

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!set || submitted.current) return;
    submitted.current = true;
    setSaveFailed(false);
    // Écriture sur le téléphone refusée (stockage plein, navigation privée…) : rien n'est
    // enregistré, on le dit et on laisse revalider.
    addSet(exercise.id, { ...set, isWarmup }).catch(() => {
      submitted.current = false;
      setSaveFailed(true);
    });
  };

  return (
    <form id={`${id}-form`} onSubmit={onSubmit} className="saisie-form" aria-label={`Nouvelle série : ${exercise.name}`}>
      <section className="saisie" aria-labelledby={`${id}-titre`}>
        <div className="saisie__tete">
          <h2 id={`${id}-titre`}>{title}</h2>
          <button className="bascule" type="button" aria-pressed={isWarmup} onClick={() => setIsWarmup(!isWarmup)}>
            Échauffement
          </button>
        </div>
        <div className={bodyweight ? 'saisie__champs saisie__champs--seul' : 'saisie__champs'}>
          {!bodyweight && <Reglage unite="kg" valeur={weight} onChange={setWeight} decritPar={lastTime ? `${id}-avant` : undefined} />}
          <Reglage unite="reps" valeur={reps} onChange={setReps} decritPar={lastTime ? `${id}-avant` : undefined} />
        </div>
        {lastTime && (
          <p className="saisie__avant" id={`${id}-avant`}>
            {title} la dernière fois&nbsp;: <b>{formatSet(lastTime)}</b>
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
                Valider <small>{formatSet(set)}</small>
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
