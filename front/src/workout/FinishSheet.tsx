import { useId, useState } from 'react';
import { Feuille } from '../ui/Feuille';
import { Icon } from '../ui/Icon';

const NAME_MAX = 60; // SAVED_NAME_MAX côté serveur

interface FinishSheetProps {
  /** keepAs : nom sous lequel garder la séance dans Mes séances, sinon rien n'est gardé. */
  onFinish: (keepAs?: string) => void;
  /** Absent : séance refaite depuis Mes séances, elle y est déjà. */
  keepName?: string;
  onAbandon: () => void;
  onClose: () => void;
}

/** Fin de séance : l'enregistrer, ou la supprimer (deux gestes), ou continuer. */
export function FinishSheet({ onFinish, onAbandon, onClose, keepName }: FinishSheetProps) {
  const id = useId();
  const [confirm, setConfirm] = useState(false);
  const [keep, setKeep] = useState(false);
  const [name, setName] = useState(keepName ?? '');
  const keepAs = keep ? name.trim() : undefined;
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
          {keepName !== undefined && (
            <>
              <button className="bascule feuille__garder" type="button" aria-pressed={keep} onClick={() => setKeep(!keep)}>
                Garder dans Mes séances
              </button>
              {keep && (
                <div className="champ">
                  <label htmlFor={`${id}-nom`}>Nom de la séance</label>
                  <input id={`${id}-nom`} value={name} maxLength={NAME_MAX} onChange={(e) => setName(e.target.value)} autoComplete="off" />
                </div>
              )}
            </>
          )}
          <button className="btn btn--action" type="button" onClick={() => onFinish(keepAs)} disabled={keep && !keepAs}>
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
