import { ApiError, apiFetch, NetworkError } from '../api';
import { clearState, readState, transact, type Op } from './store';

/**
 * Envoi de la file au serveur, dans l'ordre, une requête à la fois.
 * Chaque requête porte des identifiants créés sur le téléphone : la rejouer après une réponse
 * perdue ne crée pas de doublon côté serveur.
 */

const RETRY_MS = 30_000;

/** Compte connecté pour qui on envoie ; null = envois suspendus (pas de session vérifiée). */
let user: string | null = null;
let running = false;
let again = false;

type Outcome = 'sent' | 'retry' | 'unauthorized' | { rejected: string };

async function send(op: Op): Promise<Outcome> {
  try {
    await apiFetch(op.path, {
      method: op.method,
      headers: op.body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: op.body === undefined ? undefined : JSON.stringify(op.body),
    });
    return 'sent';
  } catch (err) {
    if (err instanceof NetworkError) return 'retry';
    if (!(err instanceof ApiError)) throw err;
    if (err.status === 401) return 'unauthorized';
    if (err.status >= 500 || err.status === 429) return 'retry';
    // Déjà supprimé côté serveur : le but est atteint.
    if (err.status === 404 && op.method === 'DELETE') return 'sent';
    return { rejected: err.message };
  }
}

/** Envoie ce qui attend. Sans danger si appelé souvent : un seul envoi tourne à la fois. */
export async function flush(): Promise<void> {
  if (running) {
    again = true;
    return;
  }
  running = true;
  try {
    for (;;) {
      const state = await readState();
      const op = state.outbox[0];
      if (!user || state.owner !== user || !op) break;
      const outcome = await send(op);
      if (outcome === 'retry') break;
      if (outcome === 'unauthorized') {
        user = null;
        break;
      }
      await transact((s) => ({
        ...s,
        outbox: s.outbox.filter((o) => o.id !== op.id),
        rejected: outcome === 'sent' ? s.rejected : [...s.rejected, { ...op, error: outcome.rejected }],
      }));
    }
  } finally {
    running = false;
    if (again) {
      again = false;
      void flush();
    }
  }
}

/**
 * Session vérifiée pour `userId` : les données locales d'un autre compte sont effacées
 * (elles ne doivent jamais partir avec la session de quelqu'un d'autre), puis l'envoi reprend.
 */
export async function adoptUser(userId: string): Promise<void> {
  const state = await readState();
  if (state.owner !== userId) {
    await (state.owner === null ? transact((s) => ({ ...s, owner: userId })) : clearState(userId));
  }
  user = userId;
  void flush();
}

/** Session perdue (401) : on garde les données, on n'envoie plus jusqu'à la reconnexion. */
export function pauseSync(): void {
  user = null;
}

/** Déconnexion : plus rien du compte sur le téléphone. */
export async function forgetLocalData(): Promise<void> {
  user = null;
  await clearState();
}

/** Relance l'envoi au retour du réseau, au retour dans l'app et toutes les 30 s. */
export function startSync(): () => void {
  const retry = () => void flush();
  const onVisible = () => document.visibilityState === 'visible' && retry();
  window.addEventListener('online', retry);
  document.addEventListener('visibilitychange', onVisible);
  const timer = setInterval(retry, RETRY_MS);
  return () => {
    window.removeEventListener('online', retry);
    document.removeEventListener('visibilitychange', onVisible);
    clearInterval(timer);
  };
}
