import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Picto } from './Picto';

describe('pictogramme de machine', () => {
  it('dessine le picto de Léa, décoratif', () => {
    const { container } = render(<Picto id="tirage-vertical" />);
    const tuile = container.querySelector('.picto')!;
    expect(tuile).toHaveAttribute('aria-hidden', 'true');
    expect(tuile.querySelector('.pv')).not.toBeNull(); // muscle visé en rouge
  });

  it('sans picto : repli neutre (haltère), jamais un autre dessin', () => {
    for (const id of [null, undefined]) {
      const { container, unmount } = render(<Picto id={id} />);
      expect(container.querySelector('.picto--neutre')).not.toBeNull();
      expect(container.querySelector('.pv')).toBeNull();
      unmount();
    }
  });
});
