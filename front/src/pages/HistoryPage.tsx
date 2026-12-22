import { Link } from 'react-router';
import { loadErrorText } from '../api';
import { formatDateTime, formatDuration } from '../history/format';
import { useWorkoutHistory } from '../history/queries';
import { Page } from './Page';

/** Séances passées, la plus récente d'abord. */
export function HistoryPage() {
  const { data, error, isPending, refetch, fetchNextPage, hasNextPage, isFetchingNextPage } = useWorkoutHistory();

  if (isPending) {
    return (
      <Page title="Historique">
        <p role="status">Chargement…</p>
      </Page>
    );
  }
  if (error && !data) {
    return (
      <Page title="Historique">
        <div role="alert">
          <p>{loadErrorText(error)}</p>
          <button type="button" onClick={() => refetch()}>
            Réessayer
          </button>
        </div>
      </Page>
    );
  }

  const workouts = data.pages.flatMap((p) => p.items);
  if (!workouts.length) {
    return (
      <Page title="Historique">
        <p>Aucune séance pour l’instant. Elles apparaîtront ici une fois terminées.</p>
        <Link to="/">Commencer une séance</Link>
      </Page>
    );
  }
  return (
    <Page title="Historique">
      <ol className="history" aria-label="Séances passées">
        {workouts.map((w) => {
          const duration = formatDuration(w.startedAt, w.finishedAt);
          return (
            <li key={w.id}>
              <Link to={`/historique/${w.id}`}>{formatDateTime(w.startedAt)}</Link>
              <span>
                {' '}
                · {w.split?.name ?? 'Séance libre'} · {w.exerciseCount} exercice{w.exerciseCount > 1 ? 's' : ''}
                {duration ? ` · ${duration}` : ' · en cours'}
              </span>
              {w.hasPr && <strong className="history__pr"> PR</strong>}
            </li>
          );
        })}
      </ol>
      {hasNextPage && (
        <button type="button" onClick={() => fetchNextPage()} disabled={isFetchingNextPage}>
          Voir plus
        </button>
      )}
      {error && <p role="alert">{loadErrorText(error)}</p>}
    </Page>
  );
}
