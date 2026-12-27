import { useEffect, useRef, type ReactNode } from 'react';
import { Bas } from './Bas';
import { Icon } from './Icon';
import { enChargement, StatutChargement, ZoneSquelette, type ModeSquelette } from './Squelette';
import { Trame, TRAME_COURTE } from './Trame';

/** Barres d'avancement (une par étape ou par machine) : faites, en cours, à venir. */
export function Barres({ total, courante, faites, libelle }: { total: number; courante: number; faites?: readonly boolean[]; libelle: string }) {
  return (
    <div className="barres" role="img" aria-label={libelle}>
      {Array.from({ length: total }, (_, i) => (
        <i key={i} data-etat={i === courante ? 'encours' : (faites ? faites[i] : i < courante) ? 'faite' : undefined} />
      ))}
    </div>
  );
}

interface EtapeProps {
  /** La question, ou ce qu'on fait sur cet écran. */
  titre: ReactNode;
  /** Étape n (à partir de 1) sur total. Absent : écran seul. */
  etape?: number;
  total?: number;
  onRetour: () => void;
  retour?: string;
  /** Bouton du bas ; absent quand toucher un choix suffit. */
  action?: ReactNode;
  className?: string;
  squelette?: { mode: ModeSquelette; libelle: string };
  children: ReactNode;
}

/**
 * Un écran = une question. En-tête rouge avec le retour et l'avancement, contenu, un seul bouton.
 * Donner une `key` par étape : le titre reprend le focus et l'écran repart du haut.
 */
export function Etape({ titre, etape, total, onRetour, retour = 'Revenir', action, className, squelette, children }: EtapeProps) {
  const h1 = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (window.scrollY > 0) window.scrollTo(0, 0);
    h1.current?.focus({ preventScroll: true });
  }, []);
  const mode = squelette?.mode ?? null;
  const occupe = enChargement(mode);
  return (
    <ZoneSquelette value={mode}>
      <div className={className ? `ecran-etape ${className}` : 'ecran-etape'} aria-busy={occupe || undefined}>
        <header className="tete zone-rouge">
          <div className="zone-rouge__aplat" />
          <Trame reglage={TRAME_COURTE} />
          <div className="zone-rouge__haut" />
          <div className="etape__barre">
            <button className="btn-ico" type="button" onClick={onRetour} aria-label={retour}>
              <Icon name="retour" />
            </button>
            {etape && total && <Barres total={total} courante={etape - 1} libelle={`Étape ${etape} sur ${total}`} />}
          </div>
          <h1 ref={h1} tabIndex={-1}>
            {titre}
          </h1>
        </header>
        <main className="etape" inert={occupe}>
          {children}
        </main>
        {squelette && <StatutChargement mode={mode} libelle={squelette.libelle} />}
        {action && <Bas nav={false} action={action} />}
      </div>
    </ZoneSquelette>
  );
}
