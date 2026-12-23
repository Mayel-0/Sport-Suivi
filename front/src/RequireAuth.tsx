import { useEffect } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router';
import { isUnauthorized, loadErrorText } from './api';
import { useMe } from './auth';
import { useFinLancement } from './lancement';
import { useThemeAttribute } from './theme';
import { adoptUser } from './workout/sync';

/** Garde des routes privées : redirige vers /login sans session ; hors ligne, garde le dernier compte connu. */
export function RequireAuth() {
  const { data: me, isPending, error, refetch } = useMe();
  const location = useLocation();
  useThemeAttribute(me?.theme);
  const userId = isUnauthorized(error) ? undefined : me?.id;

  useEffect(() => {
    if (userId) void adoptUser(userId);
  }, [userId]);
  // Premier écran prêt : compte connu (même hors ligne), renvoi vers la connexion, ou page d'erreur.
  useFinLancement(!isPending || Boolean(me));

  if (isUnauthorized(error)) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  if (me) return <Outlet />;
  if (isPending) return <p role="status">Chargement…</p>;
  return (
    <main className="page">
      <p role="alert">{loadErrorText(error)}</p>
      <button type="button" onClick={() => refetch()}>
        Réessayer
      </button>
    </main>
  );
}
