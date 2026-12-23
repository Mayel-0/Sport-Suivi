import { useEffect, useId, useRef, type ReactNode } from 'react';
import { Icon } from './Icon';

interface FeuilleProps {
  titre: string;
  onFermer: () => void;
  children: ReactNode;
  /** Formulaire : la feuille est un <form> (Entrée valide). */
  onSubmit?: () => void;
  description?: string;
}

const FOCUSABLE = 'input, select, textarea, button, [href], [tabindex]:not([tabindex="-1"])';

/**
 * Feuille du bas, modale : focus sur le premier champ (sinon le premier bouton), Échap et le
 * voile ferment, le focus revient où il était, Tab reste dans la feuille.
 */
export function Feuille({ titre, onFermer, children, onSubmit, description }: FeuilleProps) {
  const id = useId();
  const ref = useRef<HTMLElement>(null);
  const fermer = useRef(onFermer);
  useEffect(() => {
    fermer.current = onFermer;
  });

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
    <div className="voile" onClick={(e) => e.target === e.currentTarget && onFermer()}>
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
