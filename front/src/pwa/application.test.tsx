import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BlocApplication } from './BlocApplication';
import { isIos, startPwa } from './etat';
import { manques } from './horsLigne';

afterEach(() => vi.unstubAllGlobals());

describe('Profil, bloc « Application »', () => {
  it('montre la version installée (commit court et date de construction) et le bouton de mise à jour', () => {
    render(<BlocApplication />);
    expect(screen.getByRole('heading', { name: 'Application' })).toBeInTheDocument();
    expect(screen.getByText(new RegExp(__APP_COMMIT__))).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Mettre à jour l’app' })).toBeInTheDocument();
  });

  it('sans réseau, « Mettre à jour l’app » refuse et dit pourquoi', () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    render(<BlocApplication />);
    fireEvent.click(screen.getByRole('button', { name: 'Mettre à jour l’app' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Pas de réseau : mise à jour impossible. L’app actuelle reste utilisable hors ligne.');
    vi.restoreAllMocks();
  });

  it('Android : bouton « Installer » quand le navigateur le propose, qui ouvre sa fenêtre', async () => {
    startPwa();
    const prompt = vi.fn(async () => undefined);
    const event = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), { prompt, userChoice: Promise.resolve({ outcome: 'accepted' }) });
    window.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true); // pas le bandeau du navigateur
    render(<BlocApplication />);
    fireEvent.click(screen.getByRole('button', { name: 'Installer l’app' }));
    expect(prompt).toHaveBeenCalled();
    expect(await screen.findByRole('heading', { name: 'Application' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Installer l’app' })).not.toBeInTheDocument(); // installée
  });
});

describe('installation sur iPhone', () => {
  it('reconnaît iPhone et iPad (iPadOS se dit Mac tactile), pas un Mac ni Android', () => {
    expect(isIos({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', platform: 'iPhone', maxTouchPoints: 5 })).toBe(true);
    expect(isIos({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', platform: 'MacIntel', maxTouchPoints: 5 })).toBe(true);
    expect(isIos({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', platform: 'MacIntel', maxTouchPoints: 0 })).toBe(false);
    expect(isIos({ userAgent: 'Mozilla/5.0 (Linux; Android 15)', platform: 'Linux armv8l', maxTouchPoints: 5 })).toBe(false);
  });
});

describe('état hors ligne', () => {
  const tout = { serviceWorker: true, fichiers: true, corps3d: true, persistant: true };
  it('« Prêt hors ligne » seulement si l’app, le corps 3D et les données sont là', () => {
    expect(manques(tout, { fetchedAt: 1, quotaFull: false })).toEqual([]);
    expect(manques({ ...tout, corps3d: false }, { fetchedAt: 1, quotaFull: false })).toEqual(['le corps 3D']);
    expect(manques({ ...tout, serviceWorker: false }, { fetchedAt: 0, quotaFull: false })).toEqual(['l’app elle-même (ouvre-la une fois avec du réseau)', 'le catalogue et tes performances']);
    expect(manques(tout, { fetchedAt: 0, quotaFull: true })).toEqual(['le catalogue et tes performances (téléphone plein)']);
  });
});
