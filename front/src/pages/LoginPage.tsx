import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useId, useRef, useState, type FormEvent } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router';
import { ApiError, apiPost, NetworkError, type Me } from '../api';
import { ME_KEY, useMe } from '../auth';
import { Alerte } from '../ui/Alerte';
import { Bas } from '../ui/Bas';
import type { TrameOptions } from '../ui/dessinTrame';
import { Trame } from '../ui/Trame';

/** Trame longue et régulière sur toute la largeur : elle porte l'identité de l'app. */
const TRAME_MARQUE: TrameOptions = { portee: () => 92, rMax: 7, grisJusqua: 1e4 };

function ErrorText({ err }: { err: Error }) {
  if (err instanceof ApiError && err.status === 401) {
    return (
      <>
        <strong>Email ou mot de passe incorrect.</strong> Vérifie et réessaie.
      </>
    );
  }
  if (err instanceof ApiError && err.status === 429) return <>{err.message}.</>;
  if (err instanceof NetworkError) return <>Pas de connexion réseau. Vérifie ta connexion puis réessaie.</>;
  return <>Connexion impossible pour le moment. Réessaie dans un instant.</>;
}

export function LoginPage() {
  const errorId = useId();
  const formId = useId();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const from = (useLocation().state as { from?: string } | null)?.from ?? '/';
  const me = useMe();
  const password = useRef<HTMLInputElement>(null);
  const [visible, setVisible] = useState(false);

  const login = useMutation({
    mutationFn: (credentials: { email: string; password: string }) => apiPost<Me>('/auth/login', credentials),
    onSuccess: (user) => {
      queryClient.setQueryData(ME_KEY, user);
      navigate(from, { replace: true });
    },
    onError: (err) => {
      // Identifiants refusés : le mot de passe est effacé, prêt à être retapé.
      if (err instanceof ApiError && err.status === 401 && password.current) {
        password.current.value = '';
        password.current.focus();
      }
    },
  });

  // Pas sur une session refusée (401) : le compte en cache n'est plus valable.
  if (me.data && !me.error) return <Navigate to={from} replace />;

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    login.mutate({ email: String(form.get('email')), password: String(form.get('password')) });
  };

  const describedBy = login.error ? errorId : undefined;
  return (
    <div className="ecran-connexion">
      <header className="marque zone-rouge">
        <div className="zone-rouge__aplat" />
        <Trame reglage={TRAME_MARQUE} />
        <h1>
          Sport-
          <br />
          Suivi<span className="visuellement-cache"> : connexion</span>
        </h1>
      </header>

      {login.error && (
        <div className="connexion__alerte">
          <Alerte bloc id={errorId}>
            <ErrorText err={login.error} />
          </Alerte>
        </div>
      )}
      <form id={formId} onSubmit={onSubmit} className="connexion__form">
        <div className="champ">
          <label htmlFor="email">Email</label>
          <input
            id="email"
            name="email"
            type="email"
            inputMode="email"
            autoComplete="username"
            required
            aria-describedby={describedBy}
            aria-invalid={login.error ? true : undefined}
          />
        </div>
        <div className="champ mdp">
          <label htmlFor="password">Mot de passe</label>
          <input
            ref={password}
            id="password"
            name="password"
            type={visible ? 'text' : 'password'}
            autoComplete="current-password"
            required
            aria-describedby={describedBy}
            aria-invalid={login.error ? true : undefined}
          />
          <button type="button" onClick={() => setVisible(!visible)}>
            {visible ? 'Cacher' : 'Voir'}
            <span className="visuellement-cache"> le mot de passe</span>
          </button>
        </div>
      </form>
      <p className="note">Les comptes sont créés par Maël.</p>

      <Bas
        nav={false}
        action={
          <button className="btn btn--action" type="submit" form={formId} disabled={login.isPending}>
            {login.isPending ? 'Connexion…' : 'Se connecter'}
          </button>
        }
      />
    </div>
  );
}
