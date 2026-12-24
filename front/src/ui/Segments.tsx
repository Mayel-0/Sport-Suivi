import { useRef, type KeyboardEvent } from 'react';

export interface Segment<T extends string | number> {
  value: T;
  label: string;
  /** Nom lu à la place du libellé (« 6 ou plus » pour « 6+ »). */
  ariaLabel?: string;
}

interface SegmentsProps<T extends string | number> {
  options: readonly Segment<T>[];
  value: T;
  onChange: (value: T) => void;
  /** Id du titre qui nomme le groupe, sinon `label`. */
  labelledBy?: string;
  label?: string;
  /** Gros chiffres (nombre de machines). */
  chiffres?: boolean;
  disabled?: boolean;
}

/**
 * Choix segmenté (maquette v5) : un groupe de boutons radio. Les flèches déplacent le choix,
 * un seul bouton est dans l'ordre de tabulation (comportement d'un radiogroup ARIA).
 */
export function Segments<T extends string | number>({ options, value, onChange, labelledBy, label, chiffres, disabled }: SegmentsProps<T>) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const current = Math.max(0, options.findIndex((o) => o.value === value));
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
      className={chiffres ? 'segments segments--chiffres' : 'segments'}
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
          aria-checked={i === current}
          aria-label={o.ariaLabel}
          tabIndex={i === current ? 0 : -1}
          disabled={disabled}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
