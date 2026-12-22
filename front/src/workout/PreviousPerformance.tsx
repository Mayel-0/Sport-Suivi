import type { ExerciseKind, ExerciseStats } from '../api';
import { formatDay, formatKg, formatSet } from './format';

interface PreviousPerformanceProps {
  stats: ExerciseStats | undefined;
  kind: ExerciseKind;
  loading: boolean;
}

/** Dernière fois et PR, affichés à côté de la saisie. */
export function PreviousPerformance({ stats, kind, loading }: PreviousPerformanceProps) {
  if (!stats) {
    return <p className="workout-previous">{loading ? 'Chargement de la dernière fois…' : 'Dernière fois et PR indisponibles hors ligne.'}</p>;
  }
  if (!stats.last || !stats.pr) return <p className="workout-previous">Première fois sur cet exercice.</p>;
  return (
    <dl className="workout-previous">
      <dt>Dernière fois ({formatDay(stats.last.date)})</dt>
      <dd>{stats.last.sets.map(formatSet).join(' · ')}</dd>
      <dt>PR</dt>
      <dd>{formatSet(stats.pr)}</dd>
      {kind === 'weighted' && stats.e1rm && (
        <>
          <dt>1RM estimé</dt>
          <dd>{formatKg(stats.e1rm.valueKg)}</dd>
        </>
      )}
    </dl>
  );
}
