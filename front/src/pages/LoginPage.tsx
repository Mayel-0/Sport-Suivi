import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useId, useRef, useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router';
import { ApiError, apiPost, NetworkError, type Me } from '../api';
import { cachedMe, ouvrirSession, useMe } from '../auth';
import { useFinLancement } from '../lancement';
import { Alerte } from '../ui/Alerte';
import { Bas } from '../ui/Bas';
import { ChampMotDePasse, Marque } from './AuthParts';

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
  // Aucun compte gardé sur le téléphone : le formulaire s'affiche tout de suite, sans attendre le serveur
  // (2 s et plus en 3G). Une session encore valable renvoie à l'app dès que la réponse arrive.
  const [sansCompte] = useState(() => !cachedMe());
  useFinLancement(sansCompte || !me.isPending);
  const password = useRef<HTMLInputElement>(null);

  const login = useMutation({
    mutationFn: (credentials: { email: string; password: string }) => apiPost<Me>('/auth/login', credentials),
    onSuccess: async (user) => {
      await ouvrirSession(queryClient, user);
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
  // Une connexion réussie après l'erreur l'emporte sur elle.
  if (me.data && (!me.error || me.dataUpdatedAt >= me.errorUpdatedAt)) return <Navigate to={from} replace />;

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    login.mutate({ email: String(form.get('email')), password: String(form.get('password')) });
  };

  const describedBy = login.error ? errorId : undefined;
  return (
    <div className="ecran-connexion">
      <Marque>
        Sport-
        <br />
        Suivi<span className="visuellement-cache"> : connexion</span>
      </Marque>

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
        <ChampMotDePasse inputRef={password} autoComplete="current-password" describedBy={describedBy} invalid={Boolean(login.error)} />
      </form>

      <Bas
        nav={false}
        lien={
          <>
            Pas encore de compte&nbsp;?<Link to="/inscription">Créer un compte</Link>
          </>
        }
        action={
          <button className="btn btn--action" type="submit" form={formId} disabled={login.isPending}>
            {login.isPending ? 'Connexion…' : 'Se connecter'}
          </button>
        }
      />
    </div>
  );
}
