import { useRef, type KeyboardEvent, type ReactNode } from 'react';
import { Scene } from '../pages/Scene';
import { Bas } from '../ui/Bas';

/** Trois façons de partir (depart.html) ; la dernière choisie est retenue sur le téléphone. */
export type DepartMode = 'proposee' | 'perso' | 'mes';
export const DEPART_MODES: readonly { mode: DepartMode; label: string }[] = [
  { mode: 'proposee', label: 'Proposée' },
  { mode: 'perso', label: 'Perso' },
  { mode: 'mes', label: 'Mes séances' },
];
export const DEPART_PANNEAU = 'depart-panneau';
const ongletId = (mode: DepartMode) => `depart-onglet-${mode}`;

/** Onglets dans l'aplat rouge, au pouce. Flèches gauche et droite : onglet voisin (motif ARIA tabs). */
export function DepartOnglets({ value, onChange }: { value: DepartMode; onChange: (mode: DepartMode) => void }) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const current = DEPART_MODES.findIndex((m) => m.mode === value);
  const onKeyDown = (event: KeyboardEvent) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const next = (current + step + DEPART_MODES.length) % DEPART_MODES.length;
    onChange(DEPART_MODES[next].mode);
    refs.current[next]?.focus();
  };
  return (
    <div className="modes" role="tablist" aria-label="Façon de faire la séance" onKeyDown={onKeyDown}>
      {DEPART_MODES.map((m, i) => (
        <button
          key={m.mode}
          ref={(el) => {
            refs.current[i] = el;
          }}
          id={ongletId(m.mode)}
          type="button"
          role="tab"
          aria-selected={m.mode === value}
          aria-controls={DEPART_PANNEAU}
          tabIndex={m.mode === value ? 0 : -1}
          onClick={() => onChange(m.mode)}
        >
          {m.label}
        </button>
      ))}
    </div>
  );
}

/** Contenu sous la scène, relié à l'onglet choisi. */
export function DepartPanneau({ mode, children }: { mode: DepartMode; children: ReactNode }) {
  return (
    <div id={DEPART_PANNEAU} role="tabpanel" aria-labelledby={ongletId(mode)}>
      {children}
    </div>
  );
}

interface PersoDepartProps {
  onglets: ReactNode;
  mode: DepartMode;
  onStart: () => void;
  starting: boolean;
  /** Séance restée ouverte, erreur au démarrage. */
  children?: ReactNode;
  after?: ReactNode;
}

/** Séance perso : liste vide, l'app n'impose rien et n'insère aucune machine. */
export function PersoDepart({ onglets, mode, onStart, starting, children, after }: PersoDepartProps) {
  return (
    <>
      <Scene muscles={[]} onglets={onglets} courte>
        <h1 id="accueil-titre">Séance perso</h1>
      </Scene>
      <DepartPanneau mode={mode}>
        {children}
        <div className="vide">
          <strong>Rien n’est proposé.</strong>
          <p>Commence, puis choisis ta première machine. À la fin de chaque machine&nbsp;: «&nbsp;Ajouter une machine&nbsp;» ou «&nbsp;Terminer&nbsp;».</p>
        </div>
        {after}
      </DepartPanneau>
      <Bas
        action={
          <button className="btn btn--action" type="button" onClick={onStart} disabled={starting}>
            Commencer à vide
          </button>
        }
      />
    </>
  );
}
