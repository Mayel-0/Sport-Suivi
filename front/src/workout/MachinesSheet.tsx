import { Feuille } from '../ui/Feuille';
import { Icon } from '../ui/Icon';
import { Picto } from '../ui/Picto';
import { ConfirmButton } from './ConfirmButton';
import type { LocalExercise } from './store';

interface MachinesSheetProps {
  machines: LocalExercise[];
  courante: string;
  onOuvrir: (index: number) => void;
  onAjouter: () => void;
  onRetirer: () => void | Promise<void>;
  onClose: () => void;
}

const series = (n: number) => `${n} série${n > 1 ? 's' : ''}`;

/** Toute la séance : aller à une machine (une autre est prise), en ajouter une, retirer celle en cours. */
export function MachinesSheet({ machines, courante, onOuvrir, onAjouter, onRetirer, onClose }: MachinesSheetProps) {
  const nom = machines.find((m) => m.id === courante)?.name ?? '';
  return (
    <Feuille titre="Tes machines" onFermer={onClose}>
      <ol aria-label="Machines de la séance">
        {machines.map((m, i) => (
          <li key={m.id}>
            <button className="machine" type="button" onClick={() => onOuvrir(i)} aria-current={m.id === courante ? 'step' : undefined}>
              <Picto id={m.picto} />
              <span className="machine__nom">
                {m.name}
                {m.sets.length > 0 && ' '}
                {m.sets.length > 0 && <small>{series(m.sets.length)}</small>}
              </span>
              <Icon name={m.sets.length > 0 ? 'ok' : 'suite'} />
            </button>
          </li>
        ))}
      </ol>
      <div className="feuille__actions">
        <button className="btn btn--neutre" type="button" onClick={onAjouter}>
          <Icon name="plus" />
          Ajouter une machine
        </button>
        <ConfirmButton
          label={`Retirer ${nom}`}
          warning="La machine et ses séries seront retirées de la séance."
          confirmLabel="Retirer la machine"
          onConfirm={onRetirer}
        />
      </div>
    </Feuille>
  );
}
