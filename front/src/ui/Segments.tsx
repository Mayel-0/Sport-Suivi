import { useRef, type KeyboardEvent } from 'react';

export interface Segment<T extends string | number> {
  value: T;
  label: string;
  /** Nom lu à la place du libellé (« 6 ou plus » pour « 6+ »). */
  ariaLabel?: string;
}

interface SegmentsProps<T extends string | number> {
  options: readonly Segment<T>[];
  /** null : rien de choisi (réponse facultative). */
  value: T | null;
  onChange: (value: T) => void;
  /** Toucher le choix en cours le retire (réponses facultatives de /bienvenue). */
  onClear?: () => void;
  /** Id du titre qui nomme le groupe, sinon `label`. */
  labelledBy?: string;
  label?: string;
  /** Gros chiffres (nombre de machines). */
  chiffres?: boolean;
  disabled?: boolean;
  /** Classe à la place de « segments » (choix en grille : objectifs). */
  className?: string;
}

/**
 * Choix segmenté (maquette v5) : un groupe de boutons radio. Les flèches déplacent le choix,
 * un seul bouton est dans l'ordre de tabulation (comportement d'un radiogroup ARIA).
 */
export function Segments<T extends string | number>({ options, value, onChange, onClear, labelledBy, label, chiffres, disabled, className }: SegmentsProps<T>) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const checked = options.findIndex((o) => o.value === value);
  // Sans choix, le premier bouton reste atteignable au clavier.
  const current = Math.max(0, checked);
  const onKeyDown = (event: KeyboardEvent) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const next = (current + step + options.length) % options.length;
    onChange(options[next].value);
    refs.current[next]?.focus();
  };
  return (
    <div
      className={className ?? (chiffres ? 'segments segments--chiffres' : 'segments')}
      role="radiogroup"
      aria-labelledby={labelledBy}
      aria-label={labelledBy ? undefined : label}
      onKeyDown={onKeyDown}
    >
      {options.map((o, i) => (
        <button
          key={o.value}
          ref={(el) => {
            refs.current[i] = el;
          }}
          type="button"
          role="radio"
          aria-checked={i === checked}
          aria-label={o.ariaLabel}
          tabIndex={i === current ? 0 : -1}
          disabled={disabled}
          onClick={() => (i === checked && onClear ? onClear() : onChange(o.value))}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
