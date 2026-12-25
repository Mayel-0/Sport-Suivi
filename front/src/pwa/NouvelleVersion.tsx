import { useState } from 'react';
import { Icon } from '../ui/Icon';
import { applyUpdate, usePwa } from './etat';

/**
 * Nouvelle version téléchargée : un bandeau discret d'une ligne, jamais de rechargement tout seul. Rendu
 * par le cadre des écrans ordinaires seulement (Layout) : jamais pendant la saisie d'une séance ni sur son
 * bilan. Le bouton est une icône (48 px) ; pendant la mise à jour, elle tourne (sauf mouvement réduit).
 */
export function NouvelleVersion() {
  const { needRefresh } = usePwa();
  const [enCours, setEnCours] = useState(false);
  if (!needRefresh) return null;
  return (
    <div className="nouvelle-version" role="status">
      <p>Nouvelle version disponible</p>
      <button
        type="button"
        className="btn-ico nouvelle-version__maj"
        aria-label="Mettre à jour"
        aria-busy={enCours || undefined}
        disabled={enCours}
        onClick={() => {
          setEnCours(true);
          void applyUpdate().finally(() => setEnCours(false));
        }}
      >
        <Icon name="actualiser" />
      </button>
    </div>
  );
}
