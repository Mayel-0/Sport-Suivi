import type { ReactNode } from 'react';
import { Bas } from '../ui/Bas';
import { enChargement, StatutChargement, ZoneSquelette, type ModeSquelette } from '../ui/Squelette';
import { Trame, TRAME_COURTE } from '../ui/Trame';

interface PageProps {
  title: ReactNode;
  children?: ReactNode;
  /** Bouton d'action du bas, au-dessus de la navigation. */
  action?: ReactNode;
  /** Contenu ajouté dans l'en-tête rouge, sous le titre (sous-titre, recherche…). */
  entete?: ReactNode;
  /** Élément avant le titre (bouton retour). */
  avant?: ReactNode;
  className?: string;
  /** Gabarit de chargement : textes en barres (Sq), contenu inerte, annonce pour les lecteurs d'écran. */
  squelette?: { mode: ModeSquelette; libelle: string };
  /** Navigation basse (non sur /bienvenue et « Toi » : on y entre et on en sort par les boutons du bas). */
  nav?: boolean;
}

/** Écran à en-tête court (aplat rouge, trame de 22 px) et navigation basse. */
export function Page({ title, children, action, entete, avant, className, squelette, nav = true }: PageProps) {
  const mode = squelette?.mode ?? null;
  const occupe = enChargement(mode);
  return (
    <ZoneSquelette value={mode}>
    <div className={className ? `ecran ${className}` : 'ecran'} aria-busy={occupe || undefined}>
      <header className="tete zone-rouge">
        <div className="zone-rouge__aplat" />
        <Trame reglage={TRAME_COURTE} />
        <div className="zone-rouge__haut" />
        {avant}
        <h1>{title}</h1>
        {entete}
      </header>
      <main className="page" inert={occupe}>
        {children ?? <p className="etat">À venir.</p>}
      </main>
      {squelette && <StatutChargement mode={mode} libelle={squelette.libelle} />}
      <Bas action={action} nav={nav} />
    </div>
    </ZoneSquelette>
  );
}
