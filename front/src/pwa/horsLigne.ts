import { useEffect, useState } from 'react';
import { usePackStatus } from '../offline/pack';

/** Ce qui manque pour marcher en mode avion ; vide = « Prêt hors ligne ». */
export interface EtatHorsLigne {
  /** Encore en vérification (premier rendu). */
  verification: boolean;
  manque: string[];
  /** Le navigateur peut effacer les données s'il manque de place (stockage non persistant). */
  effacable: boolean;
}

interface Verifs {
  serviceWorker: boolean;
  fichiers: boolean;
  corps3d: boolean;
  persistant: boolean;
}

async function verifier(): Promise<Verifs> {
  const serviceWorker = Boolean(navigator.serviceWorker?.controller);
  let fichiers = false;
  let corps3d = false;
  if ('caches' in window) {
    const nom = (await caches.keys()).find((n) => n.startsWith('workbox-precache'));
    if (nom) {
      const urls = (await (await caches.open(nom)).keys()).map((r) => new URL(r.url).pathname);
      fichiers = urls.some((u) => u === '/index.html');
      corps3d = urls.some((u) => /\/assets\/corps-[\w-]+\.glb$/.test(u)) && urls.some((u) => /\/assets\/corps3d-[\w-]+\.js$/.test(u));
    }
  }
  const persistant = (await navigator.storage?.persisted?.().catch(() => false)) ?? false;
  return { serviceWorker, fichiers, corps3d, persistant };
}

/** Pure, testée : la liste des manques, dans l'ordre où l'utilisateur peut agir. */
export function manques(v: Verifs, paquet: { fetchedAt: number; quotaFull: boolean }): string[] {
  const liste: string[] = [];
  if (!v.serviceWorker || !v.fichiers) liste.push('l’app elle-même (ouvre-la une fois avec du réseau)');
  else if (!v.corps3d) liste.push('le corps 3D');
  if (paquet.quotaFull) liste.push('le catalogue et tes performances (téléphone plein)');
  else if (!paquet.fetchedAt) liste.push('le catalogue et tes performances');
  return liste;
}

/** Vérifié à l'ouverture du Profil, puis à chaque nouveau paquet ou changement de service worker. */
export function useEtatHorsLigne(): EtatHorsLigne {
  const paquet = usePackStatus();
  const [verifs, setVerifs] = useState<Verifs | null>(null);
  useEffect(() => {
    let actif = true;
    const relire = () => void verifier().then((v) => actif && setVerifs(v));
    relire();
    navigator.serviceWorker?.addEventListener('controllerchange', relire);
    return () => {
      actif = false;
      navigator.serviceWorker?.removeEventListener('controllerchange', relire);
    };
  }, [paquet.fetchedAt]);
  if (!verifs) return { verification: true, manque: [], effacable: false };
  return { verification: false, manque: manques(verifs, paquet), effacable: !verifs.persistant };
}
