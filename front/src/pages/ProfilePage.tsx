import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { apiPatch, apiPost, isUnauthorized, NetworkError, type Me, type Theme } from '../api';
import { DeleteAccount } from '../account/DeleteAccount';
import { ExportData } from '../account/ExportData';
import { REST_HOURS_DEFAULT, RestSetting } from '../account/RestSetting';
import { forgetAccount, ME_KEY, useMe } from '../auth';
import { flush } from '../workout/sync';
import { readState } from '../workout/store';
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

  // Séries pas encore envoyées au moment de la déconnexion : perdues si on confirme.
  const [unsent, setUnsent] = useState(0);

  const leave = async () => {
    await forgetAccount(); // plus aucune donnée du compte sur le téléphone
    queryClient.clear(); // ni en mémoire
    navigate('/login', { replace: true });
  };
  const logout = useMutation({
    mutationFn: async (force: boolean) => {
      await flush(); // dernière chance d'envoyer ce qui attend
      const pending = (await readState()).outbox.length;
      if (pending > 0 && !force) return pending;
      await apiPost<void>('/auth/logout');
      return 0;
    },
    onSuccess: (pending) => (pending > 0 ? setUnsent(pending) : leave()),
    // Session déjà expirée : rien à fermer côté serveur, on sort quand même.
    onError: (err) => isUnauthorized(err) && leave(),
  });

  return (
    <Page title="Profil">
      {me && <p>Connecté avec {me.email}</p>}
      {me && <ThemeSetting current={me.theme} />}
      {/* Compte en cache d'avant ce réglage : la valeur par défaut du serveur. */}
      {me && <RestSetting current={me.restHours ?? REST_HOURS_DEFAULT} />}
      <ExportData />
      {logout.error && !isUnauthorized(logout.error) && (
        <p role="alert">
          {logout.error instanceof NetworkError
            ? 'Pas de connexion réseau : déconnexion impossible pour le moment.'
            : 'Déconnexion impossible pour le moment. Réessayez.'}
        </p>
      )}
      {unsent > 0 ? (
        <div role="alert">
          <p>
            {unsent} modification{unsent > 1 ? 's' : ''} de séance pas encore envoyée{unsent > 1 ? 's' : ''} (pas de réseau ?). Se
            déconnecter maintenant les efface de ce téléphone.
          </p>
          <button type="button" onClick={() => logout.mutate(true)} disabled={logout.isPending}>
            Se déconnecter quand même
          </button>
          <button type="button" onClick={() => setUnsent(0)}>
            Annuler
          </button>
        </div>
      ) : (
        <button type="button" onClick={() => logout.mutate(false)} disabled={logout.isPending}>
          {logout.isPending ? 'Déconnexion…' : 'Se déconnecter'}
        </button>
      )}
      <DeleteAccount onDeleted={leave} />
    </Page>
  );
}
