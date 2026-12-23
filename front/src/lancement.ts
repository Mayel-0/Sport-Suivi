import { useEffect } from 'react';

// Écran de lancement (index.html, fragment de Léa) : retiré dès que le premier écran est prêt, connecté
// ou non, et en cas d'erreur. Il ne reste jamais bloqué : LIMITE_MS ici, et 10 s en CSS seul (lc-limite)
// si ce fichier n'a même pas pu se charger.

/** Au-delà, le bloc part même si aucun écran ne l'a signalé (route en erreur, réseau qui pend). */
export const LIMITE_MS = 6000;
/** Filet si animationend n'arrive pas (onglet en arrière-plan) : un peu plus que le fondu de 180 ms. */
const FILET_MS = 250;

let fini = false;

/** Retire le lancement. Sans effet après le premier appel ou s'il n'y en a pas (tests). */
export function finLancement(): void {
  if (fini) return;
  fini = true;
  const el = document.getElementById('lancement');
  if (!el) return;
  // Encore transparent (app prête en moins de 200 ms) : retiré sans fondu.
  if (getComputedStyle(el).opacity === '0') return el.remove();
  el.classList.add('lancement--fin');
  el.addEventListener('animationend', () => el.remove(), { once: true });
  setTimeout(() => el.remove(), FILET_MS);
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
