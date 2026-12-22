import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router';
import { apiPost, isUnauthorized, NetworkError } from '../api';
import { useMe } from '../auth';
import { Page } from './Page';

export function ProfilePage() {
  const { data: me } = useMe();
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  const leave = () => {
    queryClient.clear(); // plus aucune donnée du compte en mémoire
    navigate('/login', { replace: true });
  };
  const logout = useMutation({
    mutationFn: () => apiPost<void>('/auth/logout'),
    onSuccess: leave,
    // Session déjà expirée : rien à fermer côté serveur, on sort quand même.
    onError: (err) => isUnauthorized(err) && leave(),
  });

  return (
    <Page title="Profil">
      {me && <p>Connecté avec {me.email}</p>}
      {logout.error && !isUnauthorized(logout.error) && (
        <p role="alert">
          {logout.error instanceof NetworkError
            ? 'Pas de connexion réseau : déconnexion impossible pour le moment.'
            : 'Déconnexion impossible pour le moment. Réessayez.'}
        </p>
      )}
      <button type="button" onClick={() => logout.mutate()} disabled={logout.isPending}>
        {logout.isPending ? 'Déconnexion…' : 'Se déconnecter'}
      </button>
    </Page>
  );
}
