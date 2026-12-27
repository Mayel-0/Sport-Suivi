import { useEffect } from 'react';

// Ouverture de l'app (index.html) : le rideau de points monte, l'haltère se pose, puis le rideau s'en va
// dès que le premier écran est prêt, connecté ou non, et en cas d'erreur. Il ne reste jamais bloqué :
// LIMITE_MS ici, et 10 s en CSS seul (lc-limite) si ce fichier n'a même pas pu se charger.

/** Au-delà, le bloc part même si aucun écran ne l'a signalé (route en erreur, réseau qui pend). */
export const LIMITE_MS = 6000;
/** L'arrivée (montée et haltère) dure 840 ms : on la laisse finir, jamais plus que ça. */
export const ARRIVEE_MAX_MS = 1000;
/** Filet si animationend n'arrive pas (onglet en arrière-plan) : un peu plus que la sortie de 520 ms. */
export const FILET_MS = 700;

const SORTIES = ['lc-part', 'lc-efface'];

let fini = false;

/** Fin de l'arrivée du rideau ; tout de suite si le navigateur ne sait pas le dire. */
function arrivee(el: HTMLElement): Promise<unknown> {
  const animations = el.getAnimations?.({ subtree: true }) ?? [];
  // lc-limite (10 s) n'est pas une arrivée.
  const encours = animations.filter((a) => a.playState === 'running' && Number(a.effect?.getComputedTiming().endTime ?? 0) <= ARRIVEE_MAX_MS);
  if (!encours.length) return Promise.resolve();
  return Promise.race([Promise.allSettled(encours.map((a) => a.finished)), new Promise((r) => setTimeout(r, ARRIVEE_MAX_MS))]);
}

/** Retire le lancement. Sans effet après le premier appel ou s'il n'y en a pas (tests). */
export function finLancement(): void {
  if (fini) return;
  fini = true;
  const el = document.getElementById('lancement');
  if (!el) return;
  void arrivee(el).then(() => {
    el.classList.add('lancement--fin');
    // L'haltère finit de se poser au même instant : seule la sortie compte (lc-part, ou lc-efface en mouvement réduit).
    el.addEventListener('animationend', (e) => SORTIES.includes(e.animationName) && el.remove());
    setTimeout(() => el.remove(), FILET_MS);
  });
}

/** Limite de temps et erreurs : le lancement ne masque jamais un écran cassé ou une page blanche. */
export function surveillerLancement(): void {
  setTimeout(finLancement, LIMITE_MS);
  window.addEventListener('error', finLancement, { once: true });
  window.addEventListener('unhandledrejection', finLancement, { once: true });
}

/** Appelé par le premier écran rendu (garde des routes privées, connexion, inscription). */
export function useFinLancement(pret: boolean): void {
  useEffect(() => {
    if (pret) finLancement();
  }, [pret]);
}
