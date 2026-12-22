import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useId, type FormEvent } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router';
import { ApiError, apiPost, NetworkError, type Me } from '../api';
import { ME_KEY, useMe } from '../auth';

function errorMessage(err: Error) {
  if (err instanceof NetworkError) return 'Pas de connexion réseau. Vérifiez votre connexion puis réessayez.';
  if (err instanceof ApiError && (err.status === 401 || err.status === 429)) return err.message;
  return 'Connexion impossible pour le moment. Réessayez dans un instant.';
}

export function LoginPage() {
  const errorId = useId();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const from = (useLocation().state as { from?: string } | null)?.from ?? '/';
  const me = useMe();

  const login = useMutation({
    mutationFn: (credentials: { email: string; password: string }) => apiPost<Me>('/auth/login', credentials),
    onSuccess: (user) => {
      queryClient.setQueryData(ME_KEY, user);
      navigate(from, { replace: true });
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
    <main className="page">
      <h1>Connexion</h1>
      <form onSubmit={onSubmit}>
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
        <label htmlFor="password">Mot de passe</label>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          aria-describedby={describedBy}
          aria-invalid={login.error ? true : undefined}
        />
        {login.error && (
          <p id={errorId} role="alert">
            {errorMessage(login.error)}
          </p>
        )}
        <button type="submit" disabled={login.isPending}>
          {login.isPending ? 'Connexion…' : 'Se connecter'}
        </button>
      </form>
    </main>
  );
}
