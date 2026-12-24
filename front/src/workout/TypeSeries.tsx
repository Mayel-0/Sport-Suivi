import { useId } from 'react';
import type { SetScheme } from '../api';
import { Icon } from '../ui/Icon';

export const TYPES: Record<SetScheme, string> = { progressif: 'Progressif', constant: 'Constant', degressif: 'Dégressif' };
const NOTES: Record<SetScheme, string> = {
  progressif: 'La charge monte d’une série à l’autre.',
  constant: 'La même charge à chaque série.',
  degressif: 'Tu pars lourd, puis la charge baisse d’une série à l’autre.',
};
const ORDRE: SetScheme[] = ['progressif', 'constant', 'degressif'];

interface TypeSeriesProps {
  value: SetScheme | null;
  onChange: (value: SetScheme | null) => void;
}

/**
 * « Tes séries » au début d'une machine (seance.html, « type ») : facultatif, rien ne bloque la saisie.
 * Toucher à nouveau le type choisi le retire. Le choix est repris la fois suivante.
 */
export function TypeSeries({ value, onChange }: TypeSeriesProps) {
  const id = useId();
  return (
    <section className="types" aria-labelledby={`${id}-titre`}>
      <h2 id={`${id}-titre`}>Tes séries</h2>
      {/* Boutons à bascule plutôt que radio : aucun choix est un état valable. */}
      <div className="segments" role="group" aria-labelledby={`${id}-titre`}>
        {ORDRE.map((t) => (
          <button key={t} type="button" aria-pressed={t === value} onClick={() => onChange(t === value ? null : t)}>
            <Icon name={t} />
            {TYPES[t]}
          </button>
        ))}
      </div>
      <p className="types__note">{value ? NOTES[value] : 'Facultatif. Sans choix, l’app reprend la dernière fois.'}</p>
    </section>
  );
}
