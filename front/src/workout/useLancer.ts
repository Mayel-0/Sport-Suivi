import { useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import type { LocalState } from './store';

/**
 * Séance déjà en cours quand l'écran s'ouvre (retour arrière du navigateur) : en démarrer une autre
 * ajouterait ses machines à celle-là. Lu une fois : la séance qu'on démarre ici ne compte pas.
 */
export function useDejaEnCours(local: LocalState | null | undefined): boolean {
  const [vu, setVu] = useState<boolean>();
  if (vu === undefined && local) setVu(local.active !== null);
  return vu ?? false;
}

/** Démarre une séance puis l'ouvre. Un double appui n'en démarre qu'une ; un refus du téléphone est signalé. */
export function useLancer({ replace = true } = {}) {
  const navigate = useNavigate();
  const [enCours, setEnCours] = useState(false);
  const [echec, setEchec] = useState(false);
  const verrou = useRef(false); // un double appui arrive avant le nouveau rendu
  const lancer = async (begin: () => Promise<{ id: string }>) => {
    if (verrou.current) return;
    verrou.current = true;
    setEnCours(true);
    setEchec(false);
    try {
      const workout = await begin();
      navigate(`/seance/${workout.id}`, { replace });
    } catch {
      setEchec(true); // écriture sur le téléphone refusée : rien n'a démarré
    } finally {
      verrou.current = false;
      setEnCours(false);
    }
  };
  return { lancer, enCours, echec };
}
