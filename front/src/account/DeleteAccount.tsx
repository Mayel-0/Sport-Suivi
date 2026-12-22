import { useMutation } from '@tanstack/react-query';
import { useId, useState, type FormEvent } from 'react';
import { ApiError, apiDelete, loadErrorText } from '../api';

const errorText = (err: unknown) => {
  if (err instanceof ApiError && err.status === 403) return 'Mot de passe incorrect.';
  if (err instanceof ApiError && err.status === 429) return 'Trop de tentatives, réessayez dans 15 minutes.';
  return `Compte non supprimé. ${loadErrorText(err)}`;
};

/**
 * Suppression du compte : un geste pour ouvrir, le mot de passe redemandé, puis la confirmation.
 * `onDeleted` efface ensuite tout du téléphone (comme la déconnexion).
 */
export function DeleteAccount({ onDeleted }: { onDeleted: () => Promise<void> }) {
  const id = useId();
  const [asking, setAsking] = useState(false);
  const [password, setPassword] = useState('');
  const remove = useMutation({
    mutationFn: () => apiDelete<{ deleted: true }>('/me', { password }),
    onSuccess: onDeleted,
  });

  if (!asking) {
    return (
      <button type="button" onClick={() => setAsking(true)}>
        Supprimer mon compte et mes données
      </button>
    );
  }
  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (password && !remove.isPending) remove.mutate();
  };
  return (
    <form onSubmit={onSubmit} aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`}>Supprimer le compte</h2>
      <p>
        Toutes vos séances, séries, PR et machines perso seront effacés, sur le serveur et sur ce téléphone. C’est définitif :
        exportez vos données avant si vous voulez les garder.
      </p>
      <label htmlFor={`${id}-password`}>Mot de passe</label>
      <input
        id={`${id}-password`}
        type="password"
        autoComplete="current-password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
      />
      {remove.error && <p role="alert">{errorText(remove.error)}</p>}
      <button type="submit" disabled={!password || remove.isPending}>
        {remove.isPending ? 'Suppression…' : 'Supprimer définitivement'}
      </button>
      <button
        type="button"
        onClick={() => {
          setAsking(false);
          setPassword('');
          remove.reset();
        }}
      >
        Annuler
      </button>
    </form>
  );
}
