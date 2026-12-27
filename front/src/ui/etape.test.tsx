import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { Etape } from './Etape';

/** Un écran Etape seul ; le routeur de test arrive en « POP », comme une ouverture ou un retour. */
function ecran(onClick: () => void) {
  const router = createMemoryRouter([{ path: '/', element: <Etape titre="Question" onRetour={() => undefined} action={<button type="button" onClick={onClick}>Choix</button>}>{null}</Etape> }]);
  render(<RouterProvider router={router} />);
}

afterEach(() => vi.restoreAllMocks());

describe('Etape : arrivée par le retour ou par un appui', () => {
  it('juste après un retour du navigateur : pas d’animation, et le premier appui compte', () => {
    let now = 1_000_000;
    vi.spyOn(Date, 'now').mockImplementation(() => now);
    window.dispatchEvent(new PopStateEvent('popstate'));
    now += 50;
    const onClick = vi.fn();
    ecran(onClick);
    expect(document.querySelector('.ecran-etape')).toHaveClass('etape--retour');
    fireEvent.click(screen.getByRole('button', { name: 'Choix' }));
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('retour ancien (écran ouvert plus tard, ex. bilan après une série) : la garde du double appui reste active', () => {
    let now = 2_000_000;
    vi.spyOn(Date, 'now').mockImplementation(() => now);
    window.dispatchEvent(new PopStateEvent('popstate'));
    now += 300;
    const onClick = vi.fn();
    ecran(onClick);
    expect(document.querySelector('.ecran-etape')).not.toHaveClass('etape--retour');
    fireEvent.click(screen.getByRole('button', { name: 'Choix' })); // second appui d'un double appui
    expect(onClick).not.toHaveBeenCalled();
    now += 500;
    fireEvent.click(screen.getByRole('button', { name: 'Choix' }));
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});
