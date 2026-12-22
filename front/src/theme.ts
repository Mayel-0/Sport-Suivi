import { useEffect } from 'react';
import type { Theme } from './api';

/** Choix du compte → nom du thème de la charte (data-choix) ; « Téléphone » suit le système. */
const CHOICE: Record<Theme, 'systeme' | 'clair' | 'sombre'> = { system: 'systeme', light: 'clair', dark: 'sombre' };
const DARK_QUERY = '(prefers-color-scheme: dark)';

const systemIsDark = () => typeof matchMedia === 'function' && matchMedia(DARK_QUERY).matches;

/** Pose data-choix et data-theme (sombre | clair) sur <html> : les couleurs viennent de tokens.scss. */
export function applyTheme(theme: Theme | undefined): void {
  const choix = CHOICE[theme ?? 'system'] ?? 'systeme';
  const root = document.documentElement;
  root.dataset.choix = choix;
  root.dataset.theme = choix === 'systeme' ? (systemIsDark() ? 'sombre' : 'clair') : choix;
}

/** Thème du compte, et suivi du téléphone quand le choix est « Téléphone ». */
export function useThemeAttribute(theme: Theme | undefined): void {
  useEffect(() => {
    applyTheme(theme);
    if ((theme ?? 'system') !== 'system' || typeof matchMedia !== 'function') return;
    const media = matchMedia(DARK_QUERY);
    const follow = () => applyTheme(theme);
    media.addEventListener('change', follow);
    return () => media.removeEventListener('change', follow);
  }, [theme]);
}
