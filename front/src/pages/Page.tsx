import type { ReactNode } from 'react';
import { Bas } from '../ui/Bas';
import { Trame, TRAME_COURTE } from '../ui/Trame';

interface PageProps {
  title: string;
  children?: ReactNode;
  /** Bouton d'action du bas, au-dessus de la navigation. */
  action?: ReactNode;
  /** Contenu ajouté dans l'en-tête rouge, sous le titre (sous-titre, recherche…). */
  entete?: ReactNode;
  /** Élément avant le titre (bouton retour). */
  avant?: ReactNode;
  className?: string;
}

/** Écran à en-tête court (aplat rouge, trame de 22 px) et navigation basse. */
export function Page({ title, children, action, entete, avant, className }: PageProps) {
  return (
    <div className={className ? `ecran ${className}` : 'ecran'}>
      <header className="tete zone-rouge">
        <div className="zone-rouge__aplat" />
        <Trame reglage={TRAME_COURTE} />
        <div className="zone-rouge__haut" />
        {avant}
        <h1>{title}</h1>
        {entete}
      </header>
      <main className="page">{children ?? <p className="etat">À venir.</p>}</main>
      <Bas action={action} />
    </div>
  );
}
