import { useState, type Ref } from 'react';
import type { TrameOptions } from '../ui/dessinTrame';
import { Trame } from '../ui/Trame';

/** Trame longue et régulière sur toute la largeur : elle porte l'identité de l'app. */
const TRAME_MARQUE: TrameOptions = { portee: () => 92, rMax: 7, grisJusqua: 1e4 };

/** Nom de l'app dans le rouge, en tête de la connexion et de l'inscription. */
export function Marque({ ecran }: { ecran: string }) {
  return (
    <header className="marque zone-rouge">
      <div className="zone-rouge__aplat" />
      <Trame reglage={TRAME_MARQUE} />
      <h1>
        Sport-
        <br />
        Suivi<span className="visuellement-cache"> : {ecran}</span>
      </h1>
    </header>
  );
}

interface ChampMotDePasseProps {
  inputRef?: Ref<HTMLInputElement>;
  autoComplete: 'current-password' | 'new-password';
  describedBy?: string;
  invalid: boolean;
  minLength?: number;
}

/** Mot de passe avec bouton Voir / Cacher. */
export function ChampMotDePasse({ inputRef, autoComplete, describedBy, invalid, minLength }: ChampMotDePasseProps) {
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
        minLength={minLength}
        aria-describedby={describedBy}
        aria-invalid={invalid || undefined}
      />
      <button type="button" onClick={() => setVisible(!visible)}>
        {visible ? 'Cacher' : 'Voir'}
        <span className="visuellement-cache"> le mot de passe</span>
      </button>
    </div>
  );
}
