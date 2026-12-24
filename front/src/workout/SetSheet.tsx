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
  // Baisses du drop set, corrigeables et retirables une à une.
  const [baisses, setBaisses] = useState(() => (set.drops ?? []).map((d) => ({ weight: d.weightKg != null ? ecrireNombre(d.weightKg) : '', reps: String(d.reps) })));
  const [failed, setFailed] = useState(false);
  const values = validSet(bodyweight, weight, reps);
  const drops = baisses.map((b) => validSet(bodyweight, b.weight, b.reps));
  // Chaque palier plus léger que le précédent.
  const dropsOk = drops.every((d, i) => d && (d.weightKg ?? 0) < ((i ? drops[i - 1] : values)?.weightKg ?? 0));
  const changeBaisse = (i: number, champ: 'weight' | 'reps', v: string) => setBaisses(baisses.map((b, j) => (j === i ? { ...b, [champ]: v } : b)));

  const save = async () => {
    if (!values || !dropsOk) return;
    try {
      await updateSet(exercise.id, set.id, { ...values, isWarmup, drops: drops.filter((d) => d !== null) });
      onClose();
    } catch {
      setFailed(true);
    }
  };

  return (
    <Feuille titre={set.isWarmup ? 'Corriger l’échauffement' : `Corriger la série ${rank}`} onFermer={onClose} onSubmit={() => void save()}>
      <div className="saisie__champs">
        <Reglage unite={bodyweight ? 'lest' : 'kg'} valeur={weight} onChange={setWeight} />
        <Reglage unite="reps" valeur={reps} onChange={setReps} />
      </div>
      {baisses.map((b, i) => (
        <div className="baisse" key={i}>
          <div className="baisse__tete">
            <b>Puis, sans pause</b>
            <button className="btn-ico" type="button" aria-label={`Retirer la baisse ${i + 1}`} onClick={() => setBaisses(baisses.filter((_, j) => j !== i))}>
              <Icon name="croix" />
            </button>
          </div>
          <div className="saisie__champs">
            <Reglage unite={bodyweight ? 'lest' : 'kg'} valeur={b.weight} onChange={(v) => changeBaisse(i, 'weight', v)} />
            <Reglage unite="reps" valeur={b.reps} onChange={(v) => changeBaisse(i, 'reps', v)} />
          </div>
        </div>
      ))}
      {values && !dropsOk && <p className="saisie__avant">Chaque baisse doit être plus légère que le palier d’avant.</p>}
      <button className="bascule bascule--gauche" type="button" aria-pressed={isWarmup} onClick={() => setIsWarmup(!isWarmup)}>
        Échauffement
      </button>
      {failed && (
        <Alerte bloc>
          <strong>Correction non enregistrée sur le téléphone.</strong> Réessaie.
        </Alerte>
      )}
      <div className="feuille__actions">
        <button className="btn btn--action" type="submit" disabled={!values || !dropsOk}>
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
