import { fetchLimite } from '../api';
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

type Outcome = 'sent' | 'retry' | 'unauthorized' | { blocked: string };

/** Réponse de notre API : toujours du JSON. Une page HTML vient de Cloudflare ou de Nginx. */
async function apiBody(res: Response): Promise<{ error?: unknown } | undefined> {
  if (!res.headers.get('Content-Type')?.includes('application/json')) return undefined;
  return res.json().catch(() => undefined);
}

async function send(op: Op): Promise<Outcome> {
  let res: Response | null;
  try {
    // Serveur muet : coupée au bout de 10 s, la requête reste en tête de file et repart avec le même
    // identifiant (rien de perdu ; si le serveur l'avait faite, la rejouer ne crée pas de doublon).
    res = await fetchLimite(`/api${op.path}`, {
      method: op.method,
      credentials: 'same-origin',
      headers: op.body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: op.body === undefined ? undefined : JSON.stringify(op.body),
    });
  } catch {
    return 'retry'; // pas de réseau
  }
  if (!res) return 'retry';
  const body = await apiBody(res);
  // Pas une réponse de l'API (panne passagère d'un intermédiaire), même en 200 : à rejouer.
  if (!body) return 'retry';
  if (res.ok) return 'sent';
  if (res.status === 401) return 'unauthorized';
  if (res.status >= 500 || res.status === 429) return 'retry';
  // Déjà supprimé côté serveur : le but est atteint. Séance gardée supprimée ailleurs : la modifier n'a
  // plus d'objet, et bloquer la file retiendrait les séries derrière.
  if (res.status === 404 && (op.method === 'DELETE' || op.path.startsWith('/saved-workouts/'))) return 'sent';
  return { blocked: typeof body.error === 'string' ? body.error : `Erreur ${res.status}` };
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
      if (!user || state.owner !== user || state.blocked || !op) break;
      const outcome = await send(op);
      if (outcome === 'retry') break;
      if (outcome === 'unauthorized') {
        user = null;
        break;
      }
      if (outcome !== 'sent') {
        await transact((s) => ({ ...s, blocked: outcome.blocked }));
        break;
      }
      await transact((s) => ({ ...s, outbox: s.outbox.filter((o) => o.id !== op.id) }));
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

/** L'utilisateur relance après un refus : on renvoie la même requête. */
export async function retryBlocked(): Promise<void> {
  await transact((s) => ({ ...s, blocked: null }));
  await flush();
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
