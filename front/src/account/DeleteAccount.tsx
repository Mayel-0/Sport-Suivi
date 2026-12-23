import { useMutation } from '@tanstack/react-query';
import { useId, useState } from 'react';
import { ApiError, apiDelete, loadErrorText } from '../api';
import { Alerte } from '../ui/Alerte';
import { Feuille } from '../ui/Feuille';
import { Icon } from '../ui/Icon';

function ErrorText({ err }: { err: unknown }) {
  if (err instanceof ApiError && err.status === 403) {
    return (
      <>
        <strong>Mot de passe incorrect.</strong> Le compte n’est pas supprimé.
      </>
    );
  }
  if (err instanceof ApiError && err.status === 429) return <>Trop de tentatives, réessaie dans 15 minutes.</>;
  return <>Compte non supprimé. {loadErrorText(err)}</>;
}

/**
 * Suppression du compte : une ligne ouvre la feuille, le mot de passe est redemandé.
 * `onDeleted` efface ensuite tout du téléphone (comme la déconnexion).
 * `onExport` : le lien « exporte tes données » de la feuille.
 */
export function DeleteAccount({ onDeleted, onExport }: { onDeleted: () => Promise<void>; onExport: () => void }) {
  const id = useId();
  const [asking, setAsking] = useState(false);
  const [password, setPassword] = useState('');
  const remove = useMutation({
    mutationFn: () => apiDelete<{ deleted: true }>('/me', { password }),
    onSuccess: onDeleted,
    onError: () => setPassword(''),
  });
  const close = () => {
    setAsking(false);
    setPassword('');
    remove.reset();
  };

  return (
    <>
      <button className="supprimer" type="button" onClick={() => setAsking(true)}>
        Supprimer mon compte et mes données
        <Icon name="suite" />
      </button>
      {asking && (
        <Feuille
          titre={'Supprimer ton compte\u00a0?'}
          onFermer={close}
          onSubmit={() => password && !remove.isPending && remove.mutate()}
          description={`${id}-texte`}
        >
          <p id={`${id}-texte`}>
            Tes séances, tes séries et tes PR seront effacés pour de bon. Pour les garder,{' '}
            <button className="lien lien--texte" type="button" onClick={onExport}>
              exporte tes données
            </button>{' '}
            avant.
          </p>
          {remove.error && (
            <Alerte bloc id={`${id}-erreur`}>
              <ErrorText err={remove.error} />
            </Alerte>
          )}
          <div className="champ">
            <label htmlFor={`${id}-mdp`}>Ton mot de passe</label>
            <input
              id={`${id}-mdp`}
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              aria-invalid={remove.error ? true : undefined}
              aria-describedby={remove.error ? `${id}-erreur` : undefined}
            />
          </div>
          <div className="feuille__actions">
            <button className="btn btn--encre" type="submit" disabled={!password || remove.isPending}>
              {remove.isPending ? 'Suppression…' : 'Supprimer mon compte'}
            </button>
            <button className="btn btn--neutre" type="button" onClick={close}>
              Garder mon compte
            </button>
          </div>
        </Feuille>
      )}
    </>
  );
}
