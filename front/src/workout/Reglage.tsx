import { useId } from 'react';

interface ReglageProps {
  /** lest : kg ajoutés au poids du corps, champ vide = sans lest. */
  unite: 'kg' | 'lest' | 'reps';
  valeur: string;
  onChange: (valeur: string) => void;
  /** Texte relié au champ (« Série 3 la dernière fois… »). */
  decritPar?: string;
}

const PAS = { kg: 2.5, lest: 2.5, reps: 1 } as const;
const MOINS = { kg: 'Moins 2,5 kg', lest: 'Moins 2,5 kg de lest', reps: 'Une répétition de moins' } as const;
const NOM = { kg: 'Poids (kg)', lest: 'Lest (kg), facultatif', reps: 'Répétitions' } as const;
const PLUS = { kg: 'Plus 2,5 kg', lest: 'Plus 2,5 kg de lest', reps: 'Une répétition de plus' } as const;
const ETIQUETTE = { kg: 'kg', lest: '+ kg', reps: 'reps' } as const;

export const lireNombre = (texte: string) => (texte.trim() === '' ? NaN : Number(texte.replace(',', '.')));
export const ecrireNombre = (n: number) => String(Math.round(n * 100) / 100).replace('.', ',');

/** Champ de 3 rem centré, pavé numérique, − et + de 52 px dessous (2,5 kg ou 1 rep). */
export function Reglage({ unite, valeur, onChange, decritPar }: ReglageProps) {
  const id = useId();
  const pas = (sens: 1 | -1) => {
    const actuel = lireNombre(valeur);
    const base = Number.isFinite(actuel) ? actuel : 0;
    const suivant = Math.max(unite === 'reps' ? 1 : 0, base + sens * PAS[unite]);
    // Lest ramené à 0 : champ vidé, la série redevient « sans lest ».
    onChange(unite === 'lest' && suivant === 0 ? '' : ecrireNombre(suivant));
  };
  return (
    <div className="reglage">
      <label htmlFor={id}>
        <span>{ETIQUETTE[unite]}</span>
        <input
          id={id}
          aria-label={NOM[unite]}
          inputMode={unite === 'reps' ? 'numeric' : 'decimal'}
          value={valeur}
          onChange={(e) => onChange(e.target.value)}
          aria-describedby={decritPar}
          autoComplete="off"
        />
      </label>
      <button type="button" onClick={() => pas(-1)} aria-label={MOINS[unite]}>
        −
      </button>
      <button type="button" onClick={() => pas(1)} aria-label={PLUS[unite]}>
        +
      </button>
    </div>
  );
}
