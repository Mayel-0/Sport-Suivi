import type { ReactNode } from 'react';
import { NavLink } from 'react-router';
import { Icon, type IconName } from './Icon';

const NAV: { to: string; label: string; icon: IconName }[] = [
  { to: '/', label: 'Accueil', icon: 'maison' },
  { to: '/exercices', label: 'Exercices', icon: 'haltere' },
  { to: '/historique', label: 'Historique', icon: 'liste' },
  { to: '/profil', label: 'Profil', icon: 'perso' },
];

/** Navigation basse. aria-current posé par NavLink sur l'écran ouvert. */
export function NavBas() {
  return (
    <nav className="nav-bas" aria-label="Navigation principale">
      {NAV.map((item) => (
        <NavLink key={item.to} to={item.to} end={item.to === '/'}>
          <Icon name={item.icon} />
          {item.label}
        </NavLink>
      ))}
    </nav>
  );
}

interface BasProps {
  action?: ReactNode;
  nav?: boolean;
  /** Lien sous le bouton (connexion ↔ inscription). */
  lien?: ReactNode;
}

/**
 * Bas d'écran collant : le bouton d'action et la navigation dans un seul bloc, pour que rien
 * ne passe dessous. `nav={false}` pendant la séance et à la connexion.
 */
export function Bas({ action, nav = true, lien }: BasProps) {
  return (
    <div className={nav ? 'bas' : 'bas bas--seul'}>
      {action && <div className="bas__action">{action}</div>}
      {lien && <p className="bas__lien">{lien}</p>}
      {nav && <NavBas />}
    </div>
  );
}
