import { useEffect, useId, useLayoutEffect, useRef, type ReactNode } from 'react';
import { Icon } from './Icon';

interface FeuilleProps {
  titre: string;
  onFermer: () => void;
  children: ReactNode;
  /** Formulaire : la feuille est un <form> (Entrée valide). */
  onSubmit?: () => void;
  description?: string;
}

/** Au-delà, la copie qui descend est retirée même sans animationend (180 ms prévues). */
const SORTIE_MAX_MS = 400;

/**
 * Feuille fermée : elle est déjà retirée, le focus est revenu, rien n'attend l'animation.
 * Une copie inerte, cachée aux lecteurs d'écran, descend à sa place puis disparaît (handoff v4.1).
 */
function laisserDescendre(voile: HTMLElement) {
  const parent = voile.parentNode;
  const suivant = voile.nextSibling;
  // Après le rendu : si la feuille est toujours là (double montage en développement), rien à faire.
  queueMicrotask(() => {
    if (voile.isConnected || !parent?.isConnected) return;
    const copie = voile.cloneNode(true) as HTMLElement;
    copie.classList.add('ferme');
    copie.setAttribute('aria-hidden', 'true');
    copie.inert = true;
    copie.querySelectorAll('[id]').forEach((el) => el.removeAttribute('id'));
    parent.insertBefore(copie, suivant?.parentNode === parent ? suivant : null);
    const nom = getComputedStyle(copie).animationName;
    if (!nom || nom === 'none') return copie.remove(); // styles absents : pas de sortie animée
    const retirer = () => copie.remove();
    copie.addEventListener('animationend', (e) => e.target === copie && retirer());
    setTimeout(retirer, SORTIE_MAX_MS);
  });
}

const FOCUSABLE = 'input, select, textarea, button, [href], [tabindex]:not([tabindex="-1"])';

/**
 * Feuille du bas, modale : focus sur le premier champ (sinon le premier bouton), Échap et le
 * voile ferment, le focus revient où il était, Tab reste dans la feuille.
 */
export function Feuille({ titre, onFermer, children, onSubmit, description }: FeuilleProps) {
  const id = useId();
  const ref = useRef<HTMLElement>(null);
  const voile = useRef<HTMLDivElement>(null);
  const fermer = useRef(onFermer);
  useEffect(() => {
    fermer.current = onFermer;
  });

  useLayoutEffect(() => {
    const el = voile.current;
    return () => {
      if (el) laisserDescendre(el);
    };
  }, []);

  useEffect(() => {
    const avant = document.activeElement as HTMLElement | null;
    const feuille = ref.current;
    const premier = feuille?.querySelector<HTMLElement>('input, select') ?? feuille?.querySelector<HTMLElement>(FOCUSABLE);
    premier?.focus();
    const surTouche = (e: KeyboardEvent) => {
      if (e.key === 'Escape') fermer.current();
      if (e.key !== 'Tab' || !feuille) return;
      const elements = [...feuille.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => !el.hasAttribute('disabled'));
      const [debut, fin] = [elements[0], elements.at(-1)];
      if (e.shiftKey && document.activeElement === debut) {
        e.preventDefault();
        fin?.focus();
      } else if (!e.shiftKey && document.activeElement === fin) {
        e.preventDefault();
        debut?.focus();
      }
    };
    document.addEventListener('keydown', surTouche);
    return () => {
      document.removeEventListener('keydown', surTouche);
      avant?.focus?.();
    };
  }, []);

  const contenu = (
    <>
      <div className="feuille__tete">
        <h2 id={`${id}-titre`}>{titre}</h2>
        <button className="btn-ico" type="button" onClick={onFermer} aria-label="Fermer">
          <Icon name="croix" />
        </button>
      </div>
      {children}
    </>
  );
  const commun = {
    className: 'feuille',
    role: 'dialog',
    'aria-modal': true,
    'aria-labelledby': `${id}-titre`,
    'aria-describedby': description,
  } as const;
  return (
    <div className="voile" ref={voile} onClick={(e) => e.target === e.currentTarget && onFermer()}>
      {onSubmit ? (
        <form
          {...commun}
          ref={ref as React.RefObject<HTMLFormElement>}
          onSubmit={(e) => {
            e.preventDefault();
            onSubmit();
          }}
        >
          {contenu}
        </form>
      ) : (
        <section {...commun} ref={ref}>
          {contenu}
        </section>
      )}
    </div>
  );
}
