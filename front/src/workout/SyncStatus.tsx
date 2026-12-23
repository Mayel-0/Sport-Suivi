import { Alerte } from '../ui/Alerte';
import { Icon } from '../ui/Icon';
import { retryBlocked } from './sync';
import { useLocalState } from './useLocalState';
import { useOnline } from './useOnline';

const plural = (n: number, word: string) => `${n} ${word}${n > 1 ? 's' : ''}`;

/**
 * Envois en attente et file arrêtée par un refus du serveur. `quoi` nomme ce qui attend
 * (« série » en séance, « modification » ailleurs).
 */
export function SyncStatus({ quoi = 'modification', enAttente }: { quoi?: string; enAttente?: number }) {
  const local = useLocalState();
  const online = useOnline();
  if (!local) return null;
  const pending = enAttente ?? local.outbox.length;
  const attente = pending > 0 ? `${plural(pending, quoi)} ${pending > 1 ? 'sont' : 'est'} sur le téléphone.` : 'Rien n’est perdu.';

  if (local.blocked) {
    return (
      <Alerte
        action={
          <button type="button" onClick={() => void retryBlocked()}>
            Réessayer
          </button>
        }
      >
        <strong>Envoi arrêté.</strong> {attente} Le serveur a refusé&nbsp;: {local.blocked}.
      </Alerte>
    );
  }
  if (local.outbox.length > 0 && !online) {
    return (
      <p className="info" role="status">
        <Icon name="hors" />
        Hors connexion. {pending > 0 ? `${plural(pending, quoi)} ${pending > 1 ? 'attendent' : 'attend'} sur le téléphone.` : ''}
      </p>
    );
  }
  return (
    <p role="status" className="visuellement-cache">
      {local.outbox.length > 0 ? `${plural(local.outbox.length, 'modification')} en attente d’envoi` : ''}
    </p>
  );
}
