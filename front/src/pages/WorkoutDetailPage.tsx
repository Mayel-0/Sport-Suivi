import { Link, useNavigate, useParams } from 'react-router';
import { ApiError, loadErrorText, type Workout } from '../api';
import { formatDateTime, formatDuration } from '../history/format';
import { useDeleteWorkout, useWorkoutDetail } from '../history/queries';
import { ConfirmButton } from '../workout/ConfirmButton';
import { formatDay, formatSet } from '../workout/format';
import { useLocalState } from '../workout/useLocalState';
import { Alerte } from '../ui/Alerte';
import { Icon } from '../ui/Icon';
import { Page } from './Page';

const retour = (
  <Link className="btn-ico tete__retour" to="/historique" aria-label="Retour à l’historique">
    <Icon name="retour" />
  </Link>
);

/** Détail d'une séance passée, avec suppression confirmée. */
export function WorkoutDetailPage() {
  const { id } = useParams();
  const { data: workout, error, isPending, refetch } = useWorkoutDetail(id);

  if (isPending) {
    return (
      <Page title="Séance" avant={retour}>
        <p className="etat" role="status">
          Chargement…
        </p>
      </Page>
    );
  }
  if (error) {
    const notFound = error instanceof ApiError && error.status === 404;
    return (
      <Page title={notFound ? 'Séance introuvable' : 'Séance'} avant={retour}>
        {notFound ? (
          <p className="etat">Cette séance n’existe pas ou a été supprimée.</p>
        ) : (
          <div className="etat">
            <Alerte
              bloc
              action={
                <button type="button" onClick={() => refetch()}>
                  Réessayer
                </button>
              }
            >
              {loadErrorText(error)}
            </Alerte>
          </div>
        )}
      </Page>
    );
  }
  return <WorkoutDetail workout={workout} />;
}

function WorkoutDetail({ workout }: { workout: Workout }) {
  const local = useLocalState();
  const navigate = useNavigate();
  const remove = useDeleteWorkout();
  const duration = formatDuration(workout.startedAt, workout.finishedAt);
  // La séance en cours sur ce téléphone s'abandonne depuis son écran, sinon la file d'envoi la recréerait.
  const isLocalActive = local?.active?.id === workout.id;

  const onDelete = async () => {
    try {
      await remove.mutateAsync(workout.id);
      navigate('/historique', { replace: true });
    } catch {
      // affiché via remove.error ; la séance reste là
    }
  };

  return (
    <Page
      title={formatDay(workout.startedAt)}
      avant={retour}
      className="ecran-detail"
      entete={<p className="tete__sous">{formatDateTime(workout.startedAt)}</p>}
      action={
        isLocalActive ? (
          <Link className="btn btn--action" to={`/seance/${workout.id}`}>
            Reprendre la séance
          </Link>
        ) : undefined
      }
    >
      <p className="detail__duree">{duration ? `Durée : ${duration}` : 'Séance en cours'}</p>
      {workout.note && <p className="detail__note">{workout.note}</p>}
      {workout.exercises.length === 0 && <p className="etat">Aucun exercice saisi.</p>}
      {workout.exercises.map((e) => {
        const done = e.sets.filter((s) => s.isValidated);
        return (
          <section key={e.id} aria-labelledby={`we-${e.id}`} className="detail__exo">
            <h2 id={`we-${e.id}`}>
              <Link to={`/exercices/${e.exerciseId}`}>{e.name}</Link>
            </h2>
            {done.length ? (
              <ol>
                {done.map((s) => (
                  <li key={s.id} className={s.isWarmup ? 'echauffement' : undefined}>
                    {formatSet(s)}
                    {s.isWarmup && <small> (échauffement)</small>}
                  </li>
                ))}
              </ol>
            ) : (
              <p className="detail__vide">Aucune série.</p>
            )}
          </section>
        );
      })}

      {!isLocalActive && (
        <div className="detail__supprimer">
          <ConfirmButton
            label="Supprimer la séance"
            warning="Supprimer cette séance et toutes ses séries ? Les PR seront recalculés. C’est définitif."
            confirmLabel="Oui, supprimer"
            onConfirm={onDelete}
          />
        </div>
      )}
      {remove.isError && (
        <div className="detail__supprimer">
          <Alerte bloc>Séance non supprimée. {loadErrorText(remove.error)}</Alerte>
        </div>
      )}
    </Page>
  );
}
