import { useLayoutEffect, type RefObject } from 'react';
import { useLocation, useNavigationType } from 'react-router';

export type Sens = 'onglet' | 'avant' | 'arriere' | null;

const profondeur = (chemin: string) => chemin.split('/').filter(Boolean).length;
/** Profondeur d'un détail : /exercices/:id, /historique/:id, /seance/:id. */
const DETAIL = 2;

/**
 * Mouvement d'un changement d'écran (handoff v4.1) : retour vers l'écran parent (chevron),
 * aller vers un détail, sinon changement d'onglet. Rien si seuls les paramètres changent.
 * popSansNavigateur : retour du navigateur que le téléphone n'a pas déjà animé lui-même.
 */
export function sensNavigation(avant: string | null, apres: string, type: 'POP' | 'PUSH' | 'REPLACE', popSansNavigateur: boolean): Sens {
  if (avant === null || avant === apres) return null;
  // Retour par glissement sur iPhone : Safari joue déjà son animation, on n'en rejoue pas par-dessus.
  if (type === 'POP' && !popSansNavigateur) return null;
  if (apres !== '/' && avant.startsWith(`${apres}/`)) return 'arriere';
  if (type === 'POP') return 'arriere';
  return profondeur(apres) >= DETAIL ? 'avant' : 'onglet';
}

// Le navigateur dit s'il a déjà animé le retour (PopStateEvent.hasUAVisualTransition, Safari 18, Chrome 123).
// Sans cette information, un retour du navigateur n'est jamais animé : c'est peut-être un glissement.
let popAnime = true;
if (typeof window !== 'undefined') {
  window.addEventListener('popstate', (e) => {
    popAnime = 'hasUAVisualTransition' in e ? Boolean((e as PopStateEvent & { hasUAVisualTransition: boolean }).hasUAVisualTransition) : true;
  });
}

let cheminPrecedent: string | null = null;
const CLASSES = ['vue-onglet', 'vue-avant', 'vue-arriere'];

/**
 * Pose la classe du mouvement sur l'écran qui vient d'arriver, avant qu'il soit peint.
 * L'ancien écran est déjà retiré : rien n'attend la fin de l'animation.
 */
export function useMouvementVue(cadre: RefObject<HTMLElement | null>) {
  const { pathname } = useLocation();
  const type = useNavigationType();
  useLayoutEffect(() => {
    const sens = sensNavigation(cheminPrecedent, pathname, type, !popAnime);
    cheminPrecedent = pathname;
    popAnime = true;
    const ecran = cadre.current?.querySelector<HTMLElement>(':scope > [class^="ecran"], :scope > [class*=" ecran"]');
    if (!sens || !ecran) return;
    ecran.classList.remove(...CLASSES);
    void ecran.offsetWidth; // même écran (autre fiche) : l'animation repart
    ecran.classList.add(`vue-${sens}`);
  }, [pathname, type, cadre]);
}
