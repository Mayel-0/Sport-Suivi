import type { Exercise } from '../api';
import { Feuille } from '../ui/Feuille';
import { ChoixMachine } from './ChoixMachine';

interface AddExerciseSheetProps {
  /** Machines déjà dans la séance : jamais reproposées. */
  excludeIds: readonly number[];
  onAdd: (exercise: Exercise) => void;
  onClose: () => void;
}

/** Ajout d'une machine pendant la séance (seance.html, « ajouter »). */
export function AddExerciseSheet({ excludeIds, onAdd, onClose }: AddExerciseSheetProps) {
  return (
    <Feuille titre="Ajouter une machine" onFermer={onClose}>
      <ChoixMachine excludeIds={excludeIds} onAdd={onAdd} />
    </Feuille>
  );
}
