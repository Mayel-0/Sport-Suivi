import { useState } from 'react';

interface ConfirmButtonProps {
  label: string;
  warning: string;
  confirmLabel: string;
  onConfirm: () => void | Promise<void>;
}

/** Action destructrice en deux gestes : le premier affiche l'avertissement. */
export function ConfirmButton({ label, warning, confirmLabel, onConfirm }: ConfirmButtonProps) {
  const [asking, setAsking] = useState(false);
  if (!asking) {
    return (
      <button className="lien confirmer__ouvrir" type="button" onClick={() => setAsking(true)}>
        {label}
      </button>
    );
  }
  return (
    <div className="confirmer" role="alert">
      <p>{warning}</p>
      <button className="btn btn--encre" type="button" onClick={() => void onConfirm()}>
        {confirmLabel}
      </button>
      <button className="btn btn--neutre" type="button" onClick={() => setAsking(false)}>
        Annuler
      </button>
    </div>
  );
}
