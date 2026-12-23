import { Children, cloneElement, createContext, isValidElement, useContext, useEffect, useState, type ReactNode } from 'react';

/** Sous ce délai, aucun squelette ne se voit : une réponse rapide passe sans clignoter. */
export const DELAI_SQUELETTE_MS = 150;

/**
 * attente : données pas là, squelette posé mais invisible (moins de 150 ms).
 * squelette : barres visibles. arrive : données arrivées après un squelette vu, fondu des textes.
 * null : données déjà là (cache) ou arrivées vite, rien de particulier.
 */
export type ModeSquelette = 'attente' | 'squelette' | 'arrive' | null;

const Contexte = createContext<ModeSquelette>(null);
export const ZoneSquelette = Contexte;

export const enChargement = (mode: ModeSquelette): boolean => mode === 'attente' || mode === 'squelette';

/** Mode du squelette d'une zone, d'après l'état de sa requête. */
export function useModeSquelette(enAttente: boolean): ModeSquelette {
  const [avant, setAvant] = useState(enAttente);
  const [vu, setVu] = useState(false);
  // Nouvelle attente (autre fiche, autre filtre) : le délai de 150 ms repart de zéro.
  if (enAttente !== avant) {
    setAvant(enAttente);
    if (enAttente) setVu(false);
  }
  useEffect(() => {
    if (!enAttente) return;
    const minuteur = setTimeout(() => setVu(true), DELAI_SQUELETTE_MS);
    return () => clearTimeout(minuteur);
  }, [enAttente]);
  if (enAttente) return vu ? 'squelette' : 'attente';
  return vu ? 'arrive' : null;
}

/** Texte factice ni lu ni vu : chaque signe devient une espace de chiffre (U+2007), les espaces restent. */
function masquer(contenu: ReactNode): ReactNode {
  return Children.map(contenu, (n) => {
    if (typeof n === 'string' || typeof n === 'number') return String(n).replace(/\S/g, '\u2007');
    if (isValidElement<{ children?: ReactNode }>(n)) return cloneElement(n, undefined, masquer(n.props.children));
    return n;
  });
}

interface SqProps {
  children: ReactNode;
  /** Barre sur l'aplat rouge (titres d'en-tête). */
  rouge?: boolean;
}

/** Texte d'un gabarit : barre pendant le chargement, fondu à l'arrivée, texte simple sinon. */
export function Sq({ children, rouge = false }: SqProps) {
  const mode = useContext(Contexte);
  if (mode === 'arrive') return <span className="arrive">{children}</span>;
  if (!mode) return children;
  const classes = ['sq', rouge && 'sq--rouge', mode === 'attente' && 'sq--attente'].filter(Boolean).join(' ');
  return (
    <span className={classes} aria-hidden="true">
      {masquer(children)}
    </span>
  );
}

/** Annonce du chargement pour les lecteurs d'écran ; rien une fois les données là. */
export function StatutChargement({ mode, libelle }: { mode: ModeSquelette; libelle: string }) {
  return enChargement(mode) ? (
    <p className="visuellement-cache" role="status">
      {libelle}
    </p>
  ) : null;
}
