import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useId, type FormEvent } from 'react';
import { Link, Navigate, useNavigate } from 'react-router';
import { ApiError, apiPost, NetworkError, type Me } from '../api';
import { ME_KEY, useMe } from '../auth';
import { Alerte } from '../ui/Alerte';
import { Bas } from '../ui/Bas';
import { ChampMotDePasse, Marque } from './AuthParts';

// Même règle que le serveur (back/src/auth/password.ts).
const PASSWORD_MIN_LENGTH = 12;

interface Inscription {
  email: string;
  password: string;
  site: string;
}

function ErrorText({ err }: { err: Error }) {
  if (err instanceof NetworkError) return <>Pas de connexion réseau. Vérifie ta connexion puis réessaie.</>;
  // Messages du serveur : email pris, mot de passe trop court, plafond atteint, trop d'essais, serveur occupé.
  if (err instanceof ApiError && (err.status < 500 || err.status === 503)) return <>{err.message}</>;
  return <>Inscription impossible pour le moment. Réessaie dans un instant.</>;
}

/** Inscription ouverte (structure : l'écran est dessiné par Léa). Le compte créé est connecté. */
export function RegisterPage() {
  const errorId = useId();
  const formId = useId();
  const hintId = useId();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const me = useMe();

  const register = useMutation({
    mutationFn: (body: Inscription) => apiPost<Me>('/auth/register', body),
    onSuccess: (user) => {
      queryClient.setQueryData(ME_KEY, user);
      navigate('/', { replace: true });
    },
  });

  if (me.data && !me.error) return <Navigate to="/" replace />;

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    register.mutate({ email: String(form.get('email')), password: String(form.get('password')), site: String(form.get('site') ?? '') });
  };

  const invalid = Boolean(register.error);
  const describedBy = [hintId, register.error && errorId].filter(Boolean).join(' ');
  return (
    <div className="ecran-connexion">
      <Marque ecran="inscription" />

      {register.error && (
        <div className="connexion__alerte">
          <Alerte bloc id={errorId}>
            <ErrorText err={register.error} />
          </Alerte>
        </div>
      )}
      <form id={formId} onSubmit={onSubmit} className="connexion__form">
        <div className="champ">
          <label htmlFor="email">Email</label>
          <input id="email" name="email" type="email" inputMode="email" autoComplete="username" required aria-invalid={invalid || undefined} aria-describedby={register.error ? errorId : undefined} />
        </div>
        <ChampMotDePasse autoComplete="new-password" minLength={PASSWORD_MIN_LENGTH} describedBy={describedBy} invalid={invalid} />
        <p id={hintId} className="note">
          {PASSWORD_MIN_LENGTH} caractères minimum.
        </p>
        {/* Champ piège : invisible et hors du clavier. Un robot le remplit, le serveur refuse. */}
        <div className="visuellement-cache" aria-hidden="true">
          <label htmlFor="site">Site web (laisser vide)</label>
          <input id="site" name="site" type="text" tabIndex={-1} autoComplete="off" />
        </div>
      </form>
      <p className="note">
        On enregistre ton email, ton mot de passe sous une forme illisible et ce que tu saisis dans l’app. Tu peux supprimer ton compte et toutes tes données depuis le profil.
      </p>
      <p className="note">
        <Link to="/login">J’ai déjà un compte</Link>
      </p>

      <Bas
        nav={false}
        action={
          <button className="btn btn--action" type="submit" form={formId} disabled={register.isPending}>
            {register.isPending ? 'Création…' : 'Créer mon compte'}
          </button>
        }
      />
    </div>
  );
}
