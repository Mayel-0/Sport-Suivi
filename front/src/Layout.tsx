import { Outlet } from 'react-router';
import { SyncStatus } from './workout/SyncStatus';

/** Cadre des écrans (480 px au plus). La navigation basse est rendue par chaque écran, avec son action. */
export function Layout() {
  return (
    <div className="app">
      <SyncStatus />
      <Outlet />
    </div>
  );
}

/** Cadre sans bandeau d'envoi : la séance affiche le sien, la connexion n'en a pas. */
export function Cadre() {
  return (
    <div className="app">
      <Outlet />
    </div>
  );
}
