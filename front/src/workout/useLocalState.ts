import { useSyncExternalStore } from 'react';
import { getSnapshot, subscribe, type LocalState } from './store';

/** Données locales (séance en cours, envois en attente) ; undefined pendant la première lecture. */
export const useLocalState = (): LocalState | undefined => useSyncExternalStore(subscribe, getSnapshot);
