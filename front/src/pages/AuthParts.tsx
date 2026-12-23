import { useState, type ChangeEvent, type ReactNode, type Ref } from 'react';
import type { TrameOptions } from '../ui/dessinTrame';
import { Trame } from '../ui/Trame';

/** Trame longue et régulière sur toute la largeur : elle porte l'identité de l'app. */
export const TRAME_MARQUE: TrameOptions = { portee: () => 92, rMax: 7, grisJusqua: 1e4 };

/** Aplat rouge et trame en tête de la connexion et de l'inscription. `reglage` doit être stable. */
export function Marque({ reglage = TRAME_MARQUE, children }: { reglage?: TrameOptions; children: ReactNode }) {
  return (
    <header className="marque zone-rouge">
      <div className="zone-rouge__aplat" />
      <Trame reglage={reglage} />
      <h1>{children}</h1>
    </header>
  );
}

interface ChampMotDePasseProps {
  inputRef?: Ref<HTMLInputElement>;
  autoComplete: 'current-password' | 'new-password';
  describedBy?: string;
  invalid: boolean;
  readOnly?: boolean;
  onChange?: (event: ChangeEvent<HTMLInputElement>) => void;
  /** Sous le champ, dans le même bloc (règle de l'inscription). */
  children?: ReactNode;
}

/** Mot de passe avec bouton Voir / Cacher. */
export function ChampMotDePasse({ inputRef, autoComplete, describedBy, invalid, readOnly, onChange, children }: ChampMotDePasseProps) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="champ mdp">
      <label htmlFor="password">Mot de passe</label>
      <input
        ref={inputRef}
        id="password"
        name="password"
        type={visible ? 'text' : 'password'}
        autoComplete={autoComplete}
        required
        readOnly={readOnly}
        onChange={onChange}
        aria-describedby={describedBy}
        aria-invalid={invalid || undefined}
      />
      <button type="button" onClick={() => setVisible(!visible)}>
        {visible ? 'Cacher' : 'Voir'}
        <span className="visuellement-cache"> le mot de passe</span>
      </button>
      {children}
    </div>
  );
}
