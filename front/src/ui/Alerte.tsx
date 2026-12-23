import type { ReactNode } from 'react';
import { Icon } from './Icon';

interface AlerteProps {
  children: ReactNode;
  /** Bouton à droite (Réessayer…). */
  action?: ReactNode;
  id?: string;
  bloc?: boolean;
}

/** Erreur : bandeau ambre, icône triangle et texte. Jamais le rouge de marque. */
export function Alerte({ children, action, id, bloc = false }: AlerteProps) {
  return (
    <div className={bloc ? 'alerte alerte--bloc' : 'alerte'} role="alert" id={id}>
      <Icon name="alerte" />
      <span className="alerte__texte">{children}</span>
      {action}
    </div>
  );
}
