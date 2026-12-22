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
      <button type="button" onClick={() => setAsking(true)}>
        {label}
      </button>
    );
  }
  return (
    <div role="alert">
      <p>{warning}</p>
      <button type="button" onClick={() => void onConfirm()}>
        {confirmLabel}
      </button>
      <button type="button" onClick={() => setAsking(false)}>
        Annuler
      </button>
    </div>
  );
}
