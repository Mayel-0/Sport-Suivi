import { useId, useState } from 'react';
import { Alerte } from '../ui/Alerte';
import { Feuille } from '../ui/Feuille';
import { setDrops } from './actions';
import { dernierPalier, proposerBaisse } from './degressif';
import { formatSerie } from './format';
import { cranDe } from './proposition';
import { sameSetLastTime } from './records';
import { ecrireNombre, Reglage } from './Reglage';
import { validSet } from './SetForm';
import type { LocalExercise, LocalSet } from './store';

interface BaisseSheetProps {
  exercise: LocalExercise;
  set: LocalSet;
  /** Rang parmi les séries de travail. */
  rank: number;
  onClose: () => void;
}

/**
 * « Baisser » : un palier de plus à la série qu'on vient de faire, sans pause (drop set). Charge
 * proposée 20 % plus bas, arrondie au cran ; tout se modifie. Une seule série au compte.
 */
export function BaisseSheet({ exercise, set, rank, onClose }: BaisseSheetProps) {
  const id = useId();
  const bodyweight = exercise.kind === 'bodyweight';
  const drops = set.drops ?? [];
  const avant = sameSetLastTime(exercise, rank)?.drops?.[drops.length];
  const propose = proposerBaisse(set, exercise.kind, cranDe(exercise), avant);
  const [weight, setWeight] = useState(propose.weightKg != null ? ecrireNombre(propose.weightKg) : '');
  const [reps, setReps] = useState(propose.reps != null ? String(propose.reps) : '');
  const [failed, setFailed] = useState(false);
  const value = validSet(bodyweight, weight, reps);
  const plafond = dernierPalier(set).weightKg ?? 0;
  const tropLourd = value !== null && (value.weightKg ?? 0) >= plafond;
  const serie = value && !tropLourd ? { ...set, drops: [...drops, value] } : null;

  const save = async () => {
    if (!serie) return;
    try {
      await setDrops(exercise.id, set.id, serie.drops);
      onClose();
    } catch {
      setFailed(true);
    }
  };

  return (
    <Feuille titre="Puis, sans pause" description={`${id}-note`} onFermer={onClose} onSubmit={() => void save()}>
      <p id={`${id}-note`} className="saisie__avant">
        La baisse s’ajoute à la série {rank}&nbsp;: une seule série au compte.
      </p>
      <div className="saisie__champs">
        <Reglage unite={bodyweight ? 'lest' : 'kg'} valeur={weight} onChange={setWeight} />
        <Reglage unite="reps" valeur={reps} onChange={setReps} />
      </div>
      {tropLourd && <p className="saisie__avant">La baisse doit être plus légère que le palier d’avant.</p>}
      {failed && (
        <Alerte bloc>
          <strong>Baisse non enregistrée sur le téléphone.</strong> Réessaie.
        </Alerte>
      )}
      <div className="feuille__actions">
        <button className="btn btn--action" type="submit" disabled={!serie}>
          {serie ? (
            <>
              Valider <small>{formatSerie(serie, exercise.kind)}</small>
            </>
          ) : (
            'Valider la baisse'
          )}
        </button>
      </div>
    </Feuille>
  );
}
