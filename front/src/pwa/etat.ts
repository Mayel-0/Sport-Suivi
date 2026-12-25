import { useSyncExternalStore } from 'react';
import { flush } from '../workout/sync';

/**
 * Service worker et installation : une version nouvelle attend-elle, l'app est-elle installée ou
 * installable. Mode « prompt » : rien ne se recharge tout seul, l'utilisateur choisit le moment.
 */

/** Évènement Chrome / Android « Installer l'application » (absent des types du DOM). */
export interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export interface PwaState {
  /** Nouvelle version téléchargée, en attente du « Mettre à jour ». */
  needRefresh: boolean;
  /** Ouverte depuis l'écran d'accueil (standalone). */
  installed: boolean;
  /** Android / Chrome : le bouton « Installer » peut ouvrir la fenêtre du navigateur. */
  installable: boolean;
}

/** Envoi de la file avant de recharger : au plus ce délai, la file reste de toute façon dans IndexedDB. */
const FLUSH_BEFORE_RELOAD_MS = 3_000;

let state: PwaState = { needRefresh: false, installed: false, installable: false };
let installPrompt: InstallPromptEvent | null = null;
let registration: ServiceWorkerRegistration | undefined;
let updateSW: ((reload?: boolean) => Promise<void>) | undefined;
const listeners = new Set<() => void>();

function setState(changes: Partial<PwaState>) {
  state = { ...state, ...changes };
  for (const listener of listeners) listener();
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
export const usePwa = (): PwaState => useSyncExternalStore(subscribe, () => state, () => state);

export const isStandalone = (): boolean =>
  window.matchMedia?.('(display-mode: standalone)').matches === true || (navigator as { standalone?: boolean }).standalone === true;

/** iPhone et iPad (iPadOS se présente comme un Mac tactile) : installation par le menu Partager. */
export const isIos = (nav: Pick<Navigator, 'userAgent' | 'platform' | 'maxTouchPoints'> = navigator): boolean =>
  /iPad|iPhone|iPod/.test(nav.userAgent) || (nav.platform === 'MacIntel' && nav.maxTouchPoints > 1);

/** Cherche une nouvelle version (sans effet hors ligne ou sans service worker). */
export function checkForUpdate(): Promise<void> {
  if (!registration || !navigator.onLine) return Promise.resolve();
  return registration.update().then(
    () => undefined,
    () => undefined,
  );
}

export const getRegistration = () => registration;

/** Enregistre le service worker et écoute l'installation. Appelé une fois, avant le premier écran. */
export function startPwa(): void {
  setState({ installed: isStandalone() });
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault(); // pas de bandeau du navigateur : le bouton est dans Profil
    installPrompt = event as InstallPromptEvent;
    setState({ installable: true });
  });
  window.addEventListener('appinstalled', () => {
    installPrompt = null;
    setState({ installable: false, installed: true });
  });
  if (!('serviceWorker' in navigator)) return;
  // Version à jour : au démarrage, au retour dans l'app, au retour du réseau.
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && void checkForUpdate());
  window.addEventListener('online', () => void checkForUpdate());
  void import('virtual:pwa-register').then(({ registerSW }) => {
    updateSW = registerSW({
      onNeedRefresh: () => setState({ needRefresh: true }),
      onRegisteredSW: (_url, reg) => {
        registration = reg;
        void checkForUpdate();
      },
    });
  });
}

/** « Installer » (Android) : la fenêtre du navigateur. Une seule fois par évènement. */
export async function promptInstall(): Promise<void> {
  const prompt = installPrompt;
  if (!prompt) return;
  installPrompt = null;
  setState({ installable: false });
  await prompt.prompt();
  const { outcome } = await prompt.userChoice;
  if (outcome === 'accepted') setState({ installed: true });
}

/** Essaie d'envoyer la file, sans jamais bloquer plus de `ms`. */
export const flushBriefly = (ms = FLUSH_BEFORE_RELOAD_MS): Promise<void> =>
  Promise.race([flush().catch(() => undefined), new Promise<void>((r) => setTimeout(r, ms))]);

/** « Mettre à jour » du bandeau : active la version téléchargée, puis recharge. */
export async function applyUpdate(): Promise<void> {
  await flushBriefly();
  await updateSW?.(true);
}
