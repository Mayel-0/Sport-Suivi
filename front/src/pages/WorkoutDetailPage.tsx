import { Link, useLocation, useNavigate, useParams } from 'react-router';
import { ApiError, loadErrorText, type Workout } from '../api';
import { formatDateTime, formatDuration } from '../history/format';
import { useDeleteWorkout, useWorkoutDetail } from '../history/queries';
import { ConfirmButton } from '../workout/ConfirmButton';
import { formatDay, formatSerie } from '../workout/format';
import { useLocalState } from '../workout/useLocalState';
import { Alerte } from '../ui/Alerte';
import { Icon } from '../ui/Icon';
import { enChargement, Sq, useModeSquelette, type ModeSquelette } from '../ui/Squelette';
import { Page } from './Page';

const retour = (
  <Link className="btn-ico tete__retour" to="/historique" aria-label="Retour à l’historique">
    <Icon name="retour" />
  </Link>
);

const SERIES_FACTICES = [
  [60, 8],
  [60, 8],
  [65, 6],
] as const;
const NOMS_FACTICES = ['Presse pectorale', 'Écarté à la poulie', 'Extension triceps poulie', 'Dips', 'Pec deck', 'Pompes'];
const EXERCICES_PAR_DEFAUT = 3;

/**
 * Gabarit du chargement (seance-detail.html, état « chargement ») : autant d'exercices que la ligne
 * touchée dans l'historique en annonçait, sinon 3 exercices de 3 séries.
 */
function seanceFactice(exercices: unknown): Workout {
  const n = typeof exercices === 'number' && exercices > 0 ? Math.min(exercices, 12) : EXERCICES_PAR_DEFAUT;
  return {
    id: '',
    startedAt: '2026-12-19T18:00:00',
    finishedAt: '2026-12-19T18:52:00',
    note: null,
    exercises: Array.from({ length: n }, (_, i) => ({
      id: `factice-${i}`,
      exerciseId: -1,
      position: i,
      name: NOMS_FACTICES[i % NOMS_FACTICES.length],
      kind: 'weighted' as const,
      sets: SERIES_FACTICES.map(([weightKg, reps], j) => ({ id: `${i}-${j}`, position: j, weightKg, reps, isWarmup: false, isValidated: true })),
    })),
  };
}

/** Détail d'une séance passée, avec suppression confirmée. */
export function WorkoutDetailPage() {
  const { id } = useParams();
  const { data: workout, error, isPending, refetch } = useWorkoutDetail(id);
  const exercices: unknown = (useLocation().state as { exercices?: unknown } | null)?.exercices;
  const mode = useModeSquelette(isPending);

  if (isPending) return <WorkoutDetail workout={seanceFactice(exercices)} mode={mode} />;
  const notFound = error instanceof ApiError && error.status === 404;
  // Séance gardée sur le téléphone : un nouvel essai raté (réseau faible) ne la cache pas.
  if (error && (!workout || notFound)) {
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
  return <WorkoutDetail workout={workout} mode={mode} />;
}

function WorkoutDetail({ workout, mode }: { workout: Workout; mode: ModeSquelette }) {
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
      title={<Sq rouge>{formatDay(workout.startedAt)}</Sq>}
      avant={retour}
      className="ecran-detail"
      squelette={{ mode, libelle: 'Chargement de la séance' }}
      entete={
        <p className="tete__sous">
          <Sq rouge>{formatDateTime(workout.startedAt)}</Sq>
        </p>
      }
      action={
        isLocalActive ? (
          <Link className="btn btn--action" to={`/seance/${workout.id}`}>
            Reprendre la séance
          </Link>
        ) : undefined
      }
    >
      <p className="detail__duree">
        <Sq>{duration ? `Durée\u00a0: ${duration}` : 'Séance en cours'}</Sq>
      </p>
      {workout.note && <p className="detail__note">{workout.note}</p>}
      {workout.exercises.length === 0 && <p className="etat">Aucun exercice saisi.</p>}
      {workout.exercises.map((e) => {
        const done = e.sets.filter((s) => s.isValidated);
        return (
          <section key={e.id} aria-labelledby={`we-${e.id}`} className="detail__exo">
            <h2 id={`we-${e.id}`}>
              <Link to={`/exercices/${e.exerciseId}`}>
                <Sq>{e.name}</Sq>
              </Link>
            </h2>
            {done.length ? (
              <ol>
                {done.map((s) => (
                  <li key={s.id} className={s.isWarmup ? 'echauffement' : undefined}>
                    <Sq>
                      {formatSerie(s, e.kind)}
                      {s.isWarmup && <small> (échauffement)</small>}
                    </Sq>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="detail__vide">Aucune série.</p>
            )}
          </section>
        );
      })}

      {/* Pas pendant le chargement : sa place dépend du nombre d'exercices, il ne doit pas sauter à l'arrivée. */}
      {!isLocalActive && !enChargement(mode) && (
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
