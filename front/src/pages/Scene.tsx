import type { ReactNode } from 'react';
import { Corps2D } from '../ui/Corps2D';
import type { TrameOptions } from '../ui/dessinTrame';
import { Trame } from '../ui/Trame';

/** Trame de la fiche : longue à gauche derrière le corps, courte sous le texte, ombre sous les pieds. */
const TRAME_ACCUEIL: TrameOptions = {
  portee: (x, w) => (x < w * 0.45 ? 1 : Math.max(0.14, 1 - (x / w - 0.45) * 8)) * 120,
  pieds: { x: 0.28, rx: 0.25, bas: 14, ry: 20 },
};

/** Scène de l'accueil : corps 2D à gauche (ce que la séance travaille), texte à droite. */
interface SceneProps {
  muscles: string[];
  children: ReactNode;
  /** Gabarit de chargement : rien à toucher. */
  inert?: boolean;
  /** Onglets de départ (depart.html), en haut de l'aplat rouge, hors de la zone inerte. */
  onglets?: ReactNode;
  /** Séance perso, Mes séances : pas de corps à montrer, la scène se réduit. */
  courte?: boolean;
}

export function Scene({ muscles, children, inert, onglets, courte }: SceneProps) {
  const classes = ['scene', 'zone-rouge', onglets && 'scene--onglets', courte && 'scene--courte'].filter(Boolean).join(' ');
  return (
    <section className={classes} aria-labelledby="accueil-titre">
      <div className="zone-rouge__aplat" />
      <Trame reglage={TRAME_ACCUEIL} />
      {onglets && <div className="scene__onglets">{onglets}</div>}
      <div className="scene__inerte" inert={inert}>
        {!courte && <Corps2D principal={muscles} enBas />}
        <div className="scene__texte">{children}</div>
      </div>
    </section>
  );
}

