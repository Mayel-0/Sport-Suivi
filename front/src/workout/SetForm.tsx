import { useId, useRef, useState, type FormEvent } from 'react';
import { addSet } from './actions';
import { formatSet } from './format';
import { nextSetDefaults } from './records';
import type { LocalExercise } from './store';

const REPS_MAX = 1000;
const WEIGHT_MAX_KG = 1000;

const parseNumber = (text: string) => (text.trim() === '' ? NaN : Number(text.replace(',', '.')));

/**
 * Saisie d'une série, préremplie avec la précédente (ou la dernière fois) :
 * une série identique se valide en un seul geste.
 */
export function SetForm({ exercise }: { exercise: LocalExercise }) {
  const id = useId();
  const defaults = nextSetDefaults(exercise);
  const bodyweight = exercise.kind === 'bodyweight';
  const [weight, setWeight] = useState(defaults?.weightKg?.toString().replace('.', ',') ?? '');
  const [reps, setReps] = useState(defaults ? String(defaults.reps) : '');
  const [isWarmup, setIsWarmup] = useState(false);
  // Une série par formulaire : un double appui ne l'enregistre pas deux fois. Le formulaire
  // est remonté (key) dès que la série est enregistrée, prêt pour la suivante.
  const submitted = useRef(false);
  const [saveFailed, setSaveFailed] = useState(false);

  const weightKg = bodyweight ? null : parseNumber(weight);
  const repsCount = parseNumber(reps);
  const valid =
    Number.isInteger(repsCount) &&
    repsCount >= 1 &&
    repsCount <= REPS_MAX &&
    (weightKg === null || (Number.isFinite(weightKg) && weightKg >= 0 && weightKg <= WEIGHT_MAX_KG));

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!valid || submitted.current) return;
    submitted.current = true;
    setSaveFailed(false);
    const rounded = weightKg === null ? null : Math.round(weightKg * 100) / 100;
    // Écriture sur le téléphone refusée (stockage plein, navigation privée…) : rien n'est
    // enregistré, on le dit et on laisse revalider.
    addSet(exercise.id, { weightKg: rounded, reps: repsCount, isWarmup }).catch(() => {
      submitted.current = false;
      setSaveFailed(true);
    });
  };

  return (
    <form onSubmit={onSubmit} className="set-form" aria-label={`Nouvelle série : ${exercise.name}`}>
      {!bodyweight && (
        <>
          <label htmlFor={`${id}-kg`}>Poids (kg)</label>
          <input id={`${id}-kg`} inputMode="decimal" value={weight} onChange={(e) => setWeight(e.target.value)} />
        </>
      )}
      <label htmlFor={`${id}-reps`}>Répétitions</label>
      <input id={`${id}-reps`} inputMode="numeric" value={reps} onChange={(e) => setReps(e.target.value)} />
      <label>
        <input type="checkbox" checked={isWarmup} onChange={(e) => setIsWarmup(e.target.checked)} />
        Échauffement
      </label>
      {saveFailed && (
        <p role="alert">Série non enregistrée sur le téléphone. Vérifiez l’espace libre puis validez à nouveau.</p>
      )}
      <button type="submit" disabled={!valid}>
        {valid ? `Valider ${formatSet({ weightKg, reps: repsCount })}` : 'Valider la série'}
      </button>
    </form>
  );
}
