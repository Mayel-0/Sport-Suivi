import { Navigate, Outlet, useLocation } from 'react-router';
import { isUnauthorized, NetworkError } from './api';
import { useMe } from './auth';

/** Garde des routes privées : redirige vers /login sans session. */
export function RequireAuth() {
  const { isPending, error, refetch } = useMe();
  const location = useLocation();

  if (isPending) return <p role="status">Chargement…</p>;
  if (isUnauthorized(error)) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  if (error) {
    return (
      <main className="page">
        <p role="alert">
          {error instanceof NetworkError
            ? 'Pas de connexion réseau. Vérifiez votre connexion puis réessayez.'
            : 'Le serveur ne répond pas. Réessayez dans un instant.'}
        </p>
        <button type="button" onClick={() => refetch()}>
          Réessayer
        </button>
      </main>
    );
  }
  return <Outlet />;
}
