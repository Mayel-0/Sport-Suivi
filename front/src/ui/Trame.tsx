import { useEffect, useRef } from 'react';
import { dessinerTrame, type TrameOptions } from './dessinTrame';

/**
 * Canvas de la trame, posé dans une `.zone-rouge`. Redessiné au changement de thème
 * et de taille. `reglage` doit être stable (constante ou useMemo).
 */
export function Trame({ reglage, className = 'trame' }: { reglage: TrameOptions; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const dessiner = () => dessinerTrame(canvas, reglage);
    dessiner();
    const theme = new MutationObserver(dessiner);
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    const taille = typeof ResizeObserver === 'function' ? new ResizeObserver(dessiner) : null;
    taille?.observe(canvas);
    // L'aplat suit la hauteur du titre (accueil, fiche) : la trame part de son bord.
    const aplat = canvas.parentElement?.querySelector('.zone-rouge__aplat');
    if (aplat) taille?.observe(aplat);
    void document.fonts?.ready.then(dessiner); // la hauteur des titres change quand la police arrive
    return () => {
      theme.disconnect();
      taille?.disconnect();
    };
  }, [reglage]);
  return <canvas ref={ref} className={className} aria-hidden="true" />;
}

/** Trame courte des en-têtes (exercices, historique, profil, séance). */
export const TRAME_COURTE: TrameOptions = { portee: () => 22, rMax: 5.6, gris: false };
