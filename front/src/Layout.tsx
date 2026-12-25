import { useRef } from 'react';
import { Outlet } from 'react-router';
import { NouvelleVersion } from './pwa/NouvelleVersion';
import { useMouvementVue } from './ui/mouvementVue';
import { SyncStatus } from './workout/SyncStatus';

/** Cadre des écrans (480 px au plus). La navigation basse est rendue par chaque écran, avec son action. */
export function Layout() {
  const cadre = useRef<HTMLDivElement>(null);
  useMouvementVue(cadre);
  return (
    <div className="app" ref={cadre}>
      <SyncStatus />
      <NouvelleVersion />
      <Outlet />
    </div>
  );
}

/** Cadre sans bandeau d'envoi : la séance affiche le sien, la connexion n'en a pas. */
export function Cadre() {
  const cadre = useRef<HTMLDivElement>(null);
  useMouvementVue(cadre);
  return (
    <div className="app" ref={cadre}>
      <Outlet />
    </div>
  );
}
