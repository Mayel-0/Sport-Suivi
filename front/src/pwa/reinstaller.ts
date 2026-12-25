/**
 * « Mettre à jour l'app » (Profil) : vérifie, retélécharge, purge les caches de l'app, réinstalle le
 * service worker et recharge. Ordre choisi pour que l'app actuelle reste utilisable si quelque chose
 * échoue : tout est téléchargé et vérifié AVANT d'effacer quoi que ce soit.
 *
 * Jamais touchés : IndexedDB (séance en cours, file d'envoi, paquet hors ligne), localStorage, cookie
 * de session. Les caches ne contiennent que les fichiers de l'app (aucune réponse d'API).
 */

export type ReinstallResult =
  /** Fait : la page se recharge. */
  | 'ok'
  /** Pas de réseau : rien n'a été touché (purger casserait l'app). */
  | 'hors-ligne'
  /** Coupure pendant le téléchargement : rien n'a été effacé, l'app actuelle reste. */
  | 'echec-telechargement';

export interface ReinstallDeps {
  online: () => boolean;
  fetch: typeof fetch;
  caches: CacheStorage;
  serviceWorker: ServiceWorkerContainer | undefined;
  registration: () => ServiceWorkerRegistration | undefined;
  /** Essaie d'envoyer la file d'abord (elle reste dans IndexedDB quoi qu'il arrive). */
  flush: () => Promise<void>;
  reload: () => void;
}

/** Cache des fichiers de l'app tenu par Workbox (le seul à garder pendant le téléchargement). */
const isPrecache = (name: string) => name.startsWith('workbox-precache');
/** Une installation de service worker qui n'aboutit pas : on abandonne, l'ancienne version reste. */
const INSTALL_TIMEOUT_MS = 120_000;

/** Attend la fin de l'installation d'un service worker : true s'il est installé (en attente ou actif). */
export function installOutcome(worker: ServiceWorker, timeoutMs = INSTALL_TIMEOUT_MS): Promise<boolean> {
  if (worker.state === 'installed' || worker.state === 'activating' || worker.state === 'activated') return Promise.resolve(true);
  if (worker.state === 'redundant') return Promise.resolve(false);
  return new Promise((resolve) => {
    const timer = setTimeout(() => done(false), timeoutMs);
    const done = (ok: boolean) => {
      clearTimeout(timer);
      worker.removeEventListener('statechange', onChange);
      resolve(ok);
    };
    const onChange = () => {
      if (worker.state === 'redundant') done(false);
      else if (worker.state !== 'installing') done(true);
    };
    worker.addEventListener('statechange', onChange);
  });
}

/** Vrai réseau (pas seulement un Wi-Fi sans Internet) : le serveur répond. */
async function serverReachable(d: ReinstallDeps): Promise<boolean> {
  if (!d.online()) return false;
  const res = await d.fetch(`/version.json?t=${Date.now()}`, { cache: 'no-store' }).catch(() => null);
  return Boolean(res?.ok);
}

/** Retélécharge chaque fichier de l'app en mémoire ; null si un seul manque (rien n'est écrit). */
async function downloadAgain(d: ReinstallDeps, cache: Cache): Promise<[Request, Response][] | null> {
  const keys = await cache.keys();
  try {
    const fresh = await Promise.all(keys.map(async (req) => [req, await d.fetch(req.url, { cache: 'reload' })] as [Request, Response]));
    return fresh.every(([, res]) => res.ok) ? fresh : null;
  } catch {
    return null;
  }
}

async function deleteCaches(d: ReinstallDeps, keep: (name: string) => boolean) {
  for (const name of await d.caches.keys()) if (!keep(name)) await d.caches.delete(name);
}

export async function reinstallApp(d: ReinstallDeps): Promise<ReinstallResult> {
  if (!(await serverReachable(d))) return 'hors-ligne';
  await d.flush();
  const registration = d.registration();
  if (!registration || !d.serviceWorker) {
    d.reload(); // pas de service worker : un rechargement suffit
    return 'ok';
  }

  // 1. Nouvelle version publiée ? Son installation télécharge tout ; si elle échoue, l'ancienne reste active.
  try {
    await registration.update();
  } catch {
    return 'echec-telechargement';
  }
  const incoming = registration.installing ?? registration.waiting;
  if (incoming) {
    if (!(await installOutcome(incoming))) return 'echec-telechargement';
    // 2a. Tout est là : purge des autres caches, puis la nouvelle version prend la main et la page recharge.
    await deleteCaches(d, isPrecache);
    d.serviceWorker.addEventListener('controllerchange', () => d.reload(), { once: true });
    registration.waiting?.postMessage({ type: 'SKIP_WAITING' });
    return 'ok';
  }

  // 2b. Même version : chaque fichier est retéléchargé en mémoire, puis remplacé d'un coup.
  const precacheName = (await d.caches.keys()).find(isPrecache);
  if (precacheName) {
    const cache = await d.caches.open(precacheName);
    const fresh = await downloadAgain(d, cache);
    if (!fresh) return 'echec-telechargement';
    await Promise.all(fresh.map(([req, res]) => cache.put(req, res)));
  }
  await deleteCaches(d, isPrecache);
  // 3. Service worker retiré puis réinstallé (il retrouve les fichiers déjà téléchargés), puis rechargement.
  const scriptURL = registration.active?.scriptURL ?? '/sw.js';
  await registration.unregister();
  try {
    const fresh = await d.serviceWorker.register(scriptURL, { scope: '/' });
    const worker = fresh.installing ?? fresh.waiting ?? fresh.active;
    if (worker) await installOutcome(worker);
  } catch {
    // En ligne (vérifié plus haut) : la page rechargée réenregistre le service worker.
  }
  d.reload();
  return 'ok';
}

/** Dépendances réelles du navigateur. */
export const browserDeps = (registration: () => ServiceWorkerRegistration | undefined, flush: () => Promise<void>): ReinstallDeps => ({
  online: () => navigator.onLine,
  fetch: (...args) => fetch(...args),
  caches: window.caches,
  serviceWorker: navigator.serviceWorker,
  registration,
  flush,
  reload: () => window.location.reload(),
});
