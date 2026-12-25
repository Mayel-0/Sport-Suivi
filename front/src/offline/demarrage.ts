import { apiGet, type BodyWeight } from '../api';
import { rememberWeights } from '../account/poids';
import { rememberSaved } from '../workout/actions';
import { getSnapshot, subscribe } from '../workout/store';
import { adoptPackOwner, offlineView, refreshPack } from './pack';

/**
 * Remplissage du hors-ligne : après l'ouverture avec réseau, en arrière-plan, sans retarder
 * l'écran ; puis au retour du réseau, au retour dans l'app et quand la file d'envoi s'est vidée.
 */

/** Laisse le premier écran se dessiner et ses propres requêtes partir d'abord. */
const START_DELAY_MS = 1_500;

let persistAsked = false;

/** Le navigateur ne vide pas ce stockage sous pression (Safari l'efface sinon après 7 jours sans visite). */
async function askPersistence(): Promise<void> {
  if (persistAsked || !navigator.storage?.persist) return;
  persistAsked = true;
  if (!(await navigator.storage.persisted())) await navigator.storage.persist();
}

/** Un nouveau paquet, puis ce qui vit à côté : Mes séances (dans la séance locale) et les pesées. */
async function fill(force = false): Promise<void> {
  await refreshPack({ force });
  const view = offlineView();
  if (view) await rememberSaved(view.saved).catch(() => undefined);
  await apiGet<{ items: BodyWeight[] }>('/me/weights')
    .then(({ items }) => rememberWeights(items))
    .catch(() => undefined);
}

/** Session vérifiée pour `userId` (RequireAuth). */
export async function adoptOffline(userId: string): Promise<void> {
  await adoptPackOwner(userId);
  void askPersistence().catch(() => undefined);
  setTimeout(() => void fill(), START_DELAY_MS);
}

/** Écoute le réseau, le retour dans l'app et la file d'envoi. Renvoie de quoi arrêter. */
export function startOffline(): () => void {
  const onOnline = () => void fill();
  const onVisible = () => document.visibilityState === 'visible' && void fill();
  // Séance faite hors ligne, puis envoyée : le serveur a la vérité, on la reprend.
  let waiting = getSnapshot()?.outbox.length ?? 0;
  const stopStore = subscribe(() => {
    const now = getSnapshot()?.outbox.length ?? 0;
    if (waiting > 0 && now === 0) void fill(true);
    waiting = now;
  });
  window.addEventListener('online', onOnline);
  document.addEventListener('visibilitychange', onVisible);
  return () => {
    stopStore();
    window.removeEventListener('online', onOnline);
    document.removeEventListener('visibilitychange', onVisible);
  };
}
