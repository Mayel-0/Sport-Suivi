import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { NouvelleVersion } from './NouvelleVersion';

const updateSW = vi.fn(() => new Promise<void>(() => undefined)); // la page rechargera : ne finit jamais ici
vi.mock('virtual:pwa-register', () => ({
  registerSW: (options: { onNeedRefresh?: () => void }) => {
    setTimeout(() => options.onNeedRefresh?.(), 0);
    return updateSW;
  },
}));

describe('bandeau « Nouvelle version disponible »', () => {
  it('une ligne de texte et un bouton icône « Mettre à jour » qui tourne pendant la mise à jour', async () => {
    Object.defineProperty(navigator, 'serviceWorker', { value: {}, configurable: true });
    const { startPwa } = await import('./etat');
    render(<NouvelleVersion />);
    expect(screen.queryByText('Nouvelle version disponible')).not.toBeInTheDocument();
    act(() => startPwa());
    // Le module du service worker est chargé à part : on attend son arrivée au lieu d'un délai fixe.
    expect(await screen.findByText('Nouvelle version disponible')).toBeInTheDocument();
    const bouton = screen.getByRole('button', { name: 'Mettre à jour' });
    expect(bouton).toHaveClass('btn-ico'); // zone tactile 48 px
    expect(bouton.textContent).toBe(''); // icône seule, le nom est dans aria-label
    fireEvent.click(bouton);
    expect(bouton).toHaveAttribute('aria-busy', 'true');
    expect(bouton).toBeDisabled();
    await vi.waitFor(() => expect(updateSW).toHaveBeenCalledWith(true));
  });
});
