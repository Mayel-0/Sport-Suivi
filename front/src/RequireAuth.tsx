import { useEffect } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router';
import { isUnauthorized, loadErrorText } from './api';
import { useMe } from './auth';
import { useFinLancement } from './lancement';
import { Marque } from './pages/AuthParts';
import { Alerte } from './ui/Alerte';
import { Bas } from './ui/Bas';
import { useThemeAttribute } from './theme';
import { adoptOffline } from './offline/demarrage';
import { adoptUser } from './workout/sync';

/** Garde des routes privées : redirige vers /login sans session ; hors ligne, garde le dernier compte connu. */
export function RequireAuth() {
  const { data: me, isPending, isFetching, error, refetch } = useMe();
  const location = useLocation();
  useThemeAttribute(me?.theme);
  const userId = isUnauthorized(error) ? undefined : me?.id;

  useEffect(() => {
    if (!userId) return;
    void adoptUser(userId);
    void adoptOffline(userId);
  }, [userId]);
  // Premier écran prêt : compte connu (même hors ligne), renvoi vers la connexion, ou page d'erreur.
  useFinLancement(!isPending || Boolean(me));

  if (isUnauthorized(error)) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  if (me) return <Outlet />;
  // Compte pas encore connu (lancement dépassé) ou serveur injoignable : écran aux couleurs de la connexion.
  return (
    <div className="app">
      <div className="ecran-connexion">
        <Marque>
          Sport-
          <br />
          Suivi
        </Marque>
        {isPending ? (
          <p className="note" role="status">
            Chargement de ton compte…
          </p>
        ) : (
          <div className="connexion__alerte">
            <Alerte bloc>{loadErrorText(error)}</Alerte>
          </div>
        )}
        <Bas
          nav={false}
          action={
            !isPending && (
              <button className="btn btn--action" type="button" onClick={() => refetch()} disabled={isFetching} aria-busy={isFetching || undefined}>
                {isFetching ? 'Nouvel essai…' : 'Réessayer'}
              </button>
            )
          }
        />
      </div>
    </div>
  );
}
