import { useState } from 'react';
import { Alerte } from '../ui/Alerte';
import { Feuille } from '../ui/Feuille';
import { Icon } from '../ui/Icon';
import { updateSet } from './actions';
import { ecrireNombre, Reglage } from './Reglage';
import { validSet } from './SetForm';
import type { LocalExercise, LocalSet } from './store';

interface SetSheetProps {
  exercise: LocalExercise;
  set: LocalSet;
  /** Rang parmi les séries de travail (« Corriger la série 2 »). */
  rank: number;
  onClose: () => void;
  /** Suppression demandée : l'écran la diffère de 5 s pour permettre Annuler. */
  onDelete: () => void;
}

/** Correction d'une série validée : kg et reps, échauffement, Enregistrer, Supprimer la série. */
export function SetSheet({ exercise, set, rank, onClose, onDelete }: SetSheetProps) {
  const bodyweight = exercise.kind === 'bodyweight';
  const [weight, setWeight] = useState(set.weightKg != null ? ecrireNombre(set.weightKg) : '');
  const [reps, setReps] = useState(String(set.reps));
  const [isWarmup, setIsWarmup] = useState(set.isWarmup);
  const [failed, setFailed] = useState(false);
  const values = validSet(bodyweight, weight, reps);

  const save = async () => {
    if (!values) return;
    try {
      await updateSet(exercise.id, set.id, { ...values, isWarmup });
      onClose();
    } catch {
      setFailed(true);
    }
  };

  return (
    <Feuille titre={set.isWarmup ? 'Corriger l’échauffement' : `Corriger la série ${rank}`} onFermer={onClose} onSubmit={() => void save()}>
      <div className={bodyweight ? 'saisie__champs saisie__champs--seul' : 'saisie__champs'}>
        {!bodyweight && <Reglage unite="kg" valeur={weight} onChange={setWeight} />}
        <Reglage unite="reps" valeur={reps} onChange={setReps} />
      </div>
      <button className="bascule bascule--gauche" type="button" aria-pressed={isWarmup} onClick={() => setIsWarmup(!isWarmup)}>
        Échauffement
      </button>
      {failed && (
        <Alerte bloc>
          <strong>Correction non enregistrée sur le téléphone.</strong> Réessaie.
        </Alerte>
      )}
      <div className="feuille__actions">
        <button className="btn btn--action" type="submit" disabled={!values}>
          Enregistrer
        </button>
        <button className="btn btn--neutre" type="button" onClick={onDelete}>
          <Icon name="poubelle" />
          Supprimer la série
        </button>
      </div>
    </Feuille>
  );
}
