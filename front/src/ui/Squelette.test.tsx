import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DELAI_SQUELETTE_MS, Sq, StatutChargement, useModeSquelette, ZoneSquelette } from './Squelette';

function Zone({ enAttente }: { enAttente: boolean }) {
  const mode = useModeSquelette(enAttente);
  return (
    <ZoneSquelette value={mode}>
      <h1 data-testid="titre">
        <Sq rouge>
          Presse <small>Machine</small>
        </Sq>
      </h1>
      <StatutChargement mode={mode} libelle="Chargement de la fiche" />
    </ZoneSquelette>
  );
}

const titre = () => screen.getByTestId('titre');
const barre = () => titre().querySelector('.sq');

describe('squelettes', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('rien de visible avant 150 ms, puis des barres au texte masqué, annoncées aux lecteurs d’écran', () => {
    render(<Zone enAttente />);
    expect(barre()).toHaveClass('sq', 'sq--rouge', 'sq--attente');
    expect(barre()).toHaveAttribute('aria-hidden', 'true');
    expect(titre().textContent).toBe('\u2007'.repeat(6) + ' ' + '\u2007'.repeat(7));
    expect(screen.getByRole('status')).toHaveTextContent('Chargement de la fiche');

    act(() => vi.advanceTimersByTime(DELAI_SQUELETTE_MS));
    expect(barre()).not.toHaveClass('sq--attente');
  });

  it('données arrivées en moins de 150 ms : texte simple, sans fondu', () => {
    const { rerender } = render(<Zone enAttente />);
    act(() => vi.advanceTimersByTime(DELAI_SQUELETTE_MS - 50));
    rerender(<Zone enAttente={false} />);
    act(() => vi.advanceTimersByTime(DELAI_SQUELETTE_MS));
    expect(titre().querySelector('span')).toBeNull();
    expect(titre()).toHaveTextContent('Presse Machine');
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('données arrivées après un squelette vu : fondu des textes', () => {
    const { rerender } = render(<Zone enAttente />);
    act(() => vi.advanceTimersByTime(DELAI_SQUELETTE_MS));
    rerender(<Zone enAttente={false} />);
    expect(titre().querySelector('.arrive')).toHaveTextContent('Presse Machine');
    expect(barre()).toBeNull();
  });

  it('données déjà en cache : jamais de squelette', () => {
    render(<Zone enAttente={false} />);
    expect(titre().querySelector('span')).toBeNull();
    expect(titre()).toHaveTextContent('Presse Machine');
  });

  it('nouvelle attente : le délai de 150 ms repart de zéro', () => {
    const { rerender } = render(<Zone enAttente />);
    act(() => vi.advanceTimersByTime(DELAI_SQUELETTE_MS));
    rerender(<Zone enAttente={false} />);
    rerender(<Zone enAttente />);
    expect(barre()).toHaveClass('sq--attente');
  });
});
