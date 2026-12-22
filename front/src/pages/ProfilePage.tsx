import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router';
import { apiPatch, apiPost, isUnauthorized, NetworkError, type Me, type Theme } from '../api';
import { ME_KEY, useMe } from '../auth';
import { Page } from './Page';

const THEME_OPTIONS: { value: Theme; label: string }[] = [
  { value: 'system', label: 'Comme le téléphone' },
  { value: 'light', label: 'Clair' },
  { value: 'dark', label: 'Sombre' },
];

/** Thème enregistré dans le compte : il suit l'utilisateur d'un appareil à l'autre. */
function ThemeSetting({ current }: { current: Theme }) {
  const queryClient = useQueryClient();
  const save = useMutation({
    mutationFn: (theme: Theme) => apiPatch<Me>('/me', { theme }),
    onSuccess: (me) => queryClient.setQueryData(ME_KEY, me),
  });
  const shown = save.isPending ? save.variables : current;

  return (
    <fieldset disabled={save.isPending}>
      <legend>Thème</legend>
      {THEME_OPTIONS.map((option) => (
        <label key={option.value}>
          <input
            type="radio"
            name="theme"
            value={option.value}
            checked={shown === option.value}
            onChange={() => save.mutate(option.value)}
          />
          {option.label}
        </label>
      ))}
      {save.error && (
        <p role="alert">
          {save.error instanceof NetworkError
            ? 'Pas de connexion réseau : thème non enregistré.'
            : 'Thème non enregistré. Réessayez.'}
        </p>
      )}
    </fieldset>
  );
}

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
      {me && <ThemeSetting current={me.theme} />}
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
