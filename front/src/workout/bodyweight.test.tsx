import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { formatSet } from './format';
import { prSetIds } from './records';
import { SetForm, validSet } from './SetForm';
import type { LocalExercise } from './store';

const DIPS: LocalExercise = { id: 'we', exerciseId: 1, name: 'Dips (pectoraux)', kind: 'bodyweight', sets: [] };

describe('poids du corps : jamais « 0 kg »', () => {
  it('affiche les répétitions seules, ou le lest en plus du poids du corps', () => {
    expect(formatSet({ weightKg: null, reps: 10 }, 'bodyweight')).toBe('10 reps');
    expect(formatSet({ weightKg: 0, reps: 10 }, 'bodyweight')).toBe('10 reps');
    expect(formatSet({ weightKg: 5, reps: 8 }, 'bodyweight')).toBe('Poids du corps + 5 kg × 8');
    expect(formatSet({ weightKg: 0, reps: 10 }, 'weighted')).toBe('0 kg × 10');
  });

  it('lest vide ou à 0 = sans lest ; la charge reste obligatoire', () => {
    expect(validSet(true, '', '10')).toEqual({ weightKg: null, reps: 10 });
    expect(validSet(true, '0', '10')).toEqual({ weightKg: null, reps: 10 });
    expect(validSet(true, '7,5', '8')).toEqual({ weightKg: 7.5, reps: 8 });
    expect(validSet(true, '-5', '8')).toBeNull();
    expect(validSet(false, '', '8')).toBeNull();
  });

  it('PR : le lest le plus lourd, puis les répétitions', () => {
    const previous = { last: null, pr: { weightKg: null, reps: 15, workoutId: 'w', date: '2026-12-01' }, e1rm: null, history: [] };
    const sets = [
      { id: 'a', weightKg: null, reps: 14, isWarmup: false },
      { id: 'b', weightKg: 5, reps: 6, isWarmup: false },
      { id: 'c', weightKg: 5, reps: 8, isWarmup: false },
      { id: 'd', weightKg: null, reps: 20, isWarmup: false },
    ];
    expect([...prSetIds({ ...DIPS, sets, previous })]).toEqual(['b', 'c']);
  });

  it('la saisie propose un lest facultatif, sans « 0 kg »', () => {
    render(<SetForm exercise={DIPS} />);
    fireEvent.change(screen.getByLabelText('Répétitions'), { target: { value: '10' } });
    expect(screen.getByRole('button', { name: 'Valider 10 reps' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Plus 2,5 kg de lest' }));
    fireEvent.click(screen.getByRole('button', { name: 'Plus 2,5 kg de lest' }));
    expect(screen.getByRole('button', { name: 'Valider Poids du corps + 5 kg × 10' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Moins 2,5 kg de lest' }));
    fireEvent.click(screen.getByRole('button', { name: 'Moins 2,5 kg de lest' }));
    expect(screen.getByLabelText('Lest (kg), facultatif')).toHaveValue('');
    expect(screen.queryByText(/0 kg/)).not.toBeInTheDocument();
  });
});
