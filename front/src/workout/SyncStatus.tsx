import { transact } from './store';
import { useLocalState } from './useLocalState';

const plural = (n: number, word: string) => `${n} ${word}${n > 1 ? 's' : ''}`;

/** Envois en attente (hors ligne) et envois refusés par le serveur. */
export function SyncStatus() {
  const local = useLocalState();
  if (!local) return null;
  const pending = local.outbox.length;
  const rejected = local.rejected.length;

  return (
    <>
      <p role="status" className="sync-status">
        {pending > 0 ? `${plural(pending, 'modification')} en attente d’envoi` : ''}
      </p>
      {rejected > 0 && (
        <div role="alert" className="sync-rejected">
          <p>
            {plural(rejected, 'modification')} refusée{rejected > 1 ? 's' : ''} par le serveur : {local.rejected[0].error}
          </p>
          <button type="button" onClick={() => transact((s) => ({ ...s, rejected: [] }))}>
            J’ai compris
          </button>
        </div>
      )}
    </>
  );
}
