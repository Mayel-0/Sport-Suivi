import { useState } from 'react';
import { Feuille } from '../ui/Feuille';
import { Icon } from '../ui/Icon';

interface FinishSheetProps {
  onFinish: () => void;
  onAbandon: () => void;
  onClose: () => void;
}

/** Fin de séance : l'enregistrer, ou la supprimer (deux gestes), ou continuer. */
export function FinishSheet({ onFinish, onAbandon, onClose }: FinishSheetProps) {
  const [confirm, setConfirm] = useState(false);
  return (
    <Feuille titre={confirm ? 'Supprimer la séance\u00a0?' : 'Terminer la séance\u00a0?'} onFermer={onClose}>
      {confirm ? (
        <>
          <p>La séance et toutes ses séries seront supprimées, sur le téléphone et sur le serveur.</p>
          <div className="feuille__actions">
            <button className="btn btn--encre" type="button" onClick={onAbandon}>
              Supprimer la séance
            </button>
            <button className="btn btn--neutre" type="button" onClick={() => setConfirm(false)}>
              Garder la séance
            </button>
          </div>
        </>
      ) : (
        <div className="feuille__actions">
          <button className="btn btn--action" type="button" onClick={onFinish}>
            Terminer et enregistrer
          </button>
          <button className="btn btn--neutre" type="button" onClick={onClose}>
            Continuer la séance
          </button>
          <button className="btn btn--neutre" type="button" onClick={() => setConfirm(true)}>
            <Icon name="poubelle" />
            Supprimer la séance
          </button>
        </div>
      )}
    </Feuille>
  );
}
