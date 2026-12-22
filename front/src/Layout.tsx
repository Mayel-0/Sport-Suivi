import { NavLink, Outlet } from 'react-router';
import { SyncStatus } from './workout/SyncStatus';

const NAV_ITEMS = [
  { to: '/', label: 'Accueil' },
  { to: '/exercices', label: 'Exercices' },
  { to: '/historique', label: 'Historique' },
  { to: '/profil', label: 'Profil' },
] as const;

export function Layout() {
  return (
    <>
      <SyncStatus />
      <Outlet />
      <nav className="bottom-nav" aria-label="Navigation principale">
        <ul>
          {NAV_ITEMS.map((item) => (
            <li key={item.to}>
              <NavLink to={item.to} end={item.to === '/'}>
                {item.label}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
    </>
  );
}
