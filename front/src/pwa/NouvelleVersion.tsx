import { useState } from 'react';
import { applyUpdate, usePwa } from './etat';

/**
 * Nouvelle version téléchargée : un bandeau discret, jamais de rechargement tout seul. Rendu par le
 * cadre des écrans ordinaires seulement (Layout) : jamais pendant la saisie d'une séance ni sur son bilan.
 */
export function NouvelleVersion() {
  const { needRefresh } = usePwa();
  const [enCours, setEnCours] = useState(false);
  if (!needRefresh) return null;
  return (
    <p className="info nouvelle-version" role="status">
      <span>Nouvelle version disponible.</span>
      <button
        type="button"
        className="btn btn--neutre"
        aria-busy={enCours || undefined}
        disabled={enCours}
        onClick={() => {
          setEnCours(true);
          void applyUpdate().finally(() => setEnCours(false));
        }}
      >
        {enCours ? 'Mise à jour…' : 'Mettre à jour'}
      </button>
    </p>
  );
}
