import { retryBlocked } from './sync';
import { useLocalState } from './useLocalState';

const plural = (n: number, word: string) => `${n} ${word}${n > 1 ? 's' : ''}`;

/** Envois en attente (hors ligne) et file arrêtée par un refus du serveur. */
export function SyncStatus() {
  const local = useLocalState();
  if (!local) return null;
  const pending = local.outbox.length;

  return (
    <>
      <p role="status" className="sync-status">
        {pending > 0 ? `${plural(pending, 'modification')} en attente d’envoi` : ''}
      </p>
      {local.blocked && (
        <div role="alert" className="sync-blocked">
          <p>
            Envoi arrêté, le serveur a refusé : {local.blocked}. Rien n’est perdu, tout reste sur ce téléphone.
          </p>
          <button type="button" onClick={() => void retryBlocked()}>
            Réessayer l’envoi
          </button>
        </div>
      )}
    </>
  );
}
