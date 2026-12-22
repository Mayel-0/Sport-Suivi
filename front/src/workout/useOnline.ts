import { useSyncExternalStore } from 'react';

const subscribe = (listener: () => void) => {
  window.addEventListener('online', listener);
  window.addEventListener('offline', listener);
  return () => {
    window.removeEventListener('online', listener);
    window.removeEventListener('offline', listener);
  };
};

/** Le téléphone se croit en ligne (navigator.onLine) : sert seulement à choisir le message. */
export const useOnline = () => useSyncExternalStore(subscribe, () => navigator.onLine, () => true);
