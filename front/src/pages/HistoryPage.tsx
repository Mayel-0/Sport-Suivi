import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { apiGet, loadErrorText, type WorkoutPage } from '../api';
import { useWorkoutHistory } from '../history/queries';
import { Alerte } from '../ui/Alerte';
import { Page } from './Page';

const MONTH_MAX = 100; // une séance par jour au plus, en pratique
const JOURS = [
  ['L', 'lundi'],
  ['M', 'mardi'],
  ['M', 'mercredi'],
  ['J', 'jeudi'],
  ['V', 'vendredi'],
  ['S', 'samedi'],
  ['D', 'dimanche'],
] as const;

type Item = WorkoutPage['items'][number];

/** Séances passées : le mois en points (un par jour), puis la liste, la plus récente d'abord. */
export function HistoryPage() {
  const { data, error, isPending, refetch, fetchNextPage, hasNextPage, isFetchingNextPage } = useWorkoutHistory();
  const workouts = data?.pages.flatMap((p) => p.items) ?? [];

  return (
    <Page title="Historique" className="ecran-historique">
      {isPending && (
        <p className="etat" role="status">
          Chargement…
        </p>
      )}
      {error && !data && (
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
      {data && (
        <>
          <Mois vide={workouts.length === 0} />
          {workouts.length === 0 ? (
            <div className="vide">
              <p>Pas encore de séance</p>
              <p>Ta première séance apparaîtra ici, avec un point dans le mois.</p>
              <Link className="btn btn--action" to="/">
                Commencer une séance
              </Link>
            </div>
          ) : (
            <section className="seances" aria-labelledby="seances-titre">
              <h2 id="seances-titre" className="visuellement-cache">
                Séances
              </h2>
              <ol aria-label="Séances passées">
                {workouts.map((w) => (
                  <SeanceLigne key={w.id} workout={w} />
                ))}
              </ol>
              {hasNextPage && (
                <button className="btn btn--neutre plus" type="button" onClick={() => fetchNextPage()} disabled={isFetchingNextPage}>
                  {isFetchingNextPage ? 'Chargement…' : 'Voir plus'}
                </button>
              )}
              {error && <Alerte bloc>{loadErrorText(error)}</Alerte>}
            </section>
          )}
        </>
      )}
    </Page>
  );
}

function SeanceLigne({ workout: w }: { workout: Item }) {
  const d = new Date(w.startedAt);
  const jour = d.toLocaleDateString('fr-FR', { weekday: 'short' });
  const mois = d.toLocaleDateString('fr-FR', { month: 'short' });
  return (
    <li>
      <Link to={`/historique/${w.id}`}>
        <time dateTime={w.startedAt}>
          {d.getDate()}
          <small>
            {jour} {mois}
          </small>
        </time>
        <span>
          {w.split?.name ?? 'Séance libre'}
          {!w.finishedAt && <small>en cours</small>}
        </span>
        {w.hasPr && (
          <span className="marque-pr">
            PR<span className="visuellement-cache"> battu</span>
          </span>
        )}
      </Link>
    </li>
  );
}

/** Mois en cours : gros point rouge les jours de séance, anneau si un PR, contour aujourd'hui. */
function Mois({ vide }: { vide: boolean }) {
  const now = new Date();
  const debut = new Date(now.getFullYear(), now.getMonth(), 1);
  const { data } = useQuery({
    queryKey: ['workouts', 'month', debut.toISOString()],
    queryFn: () => apiGet<WorkoutPage>(`/workouts?from=${encodeURIComponent(debut.toISOString())}&limit=${MONTH_MAX}`),
  });
  const parJour = new Map<number, boolean>();
  for (const w of data?.items ?? []) {
    const d = new Date(w.startedAt);
    if (d.getMonth() === debut.getMonth()) parJour.set(d.getDate(), (parJour.get(d.getDate()) ?? false) || w.hasPr);
  }
  const jours = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const avant = (debut.getDay() + 6) % 7; // lundi en premier
  const nom = debut.toLocaleDateString('fr-FR', { month: 'long' });
  const titre = nom.charAt(0).toUpperCase() + nom.slice(1);
  const n = parJour.size;
  const prs = [...parJour.values()].filter(Boolean).length;
  const derniere = n ? Math.max(...parJour.keys()) : null;
  const resume = !data
    ? `${titre} : chargement`
    : n
      ? `${titre} : ${n} ${n > 1 ? 'séances' : 'séance'}${prs ? `, dont ${prs} avec un PR` : ''}. Dernière le ${derniere}.`
      : `${titre} : aucune séance`;

  return (
    <section className="mois" aria-labelledby="mois-titre">
      <div className="mois__tete">
        <h2 id="mois-titre">{titre}</h2>
        {n > 0 && <p>{n > 1 ? `${n} séances` : '1 séance'}</p>}
      </div>
      <div className="grille" role="img" aria-label={resume}>
        {JOURS.map(([court, long]) => (
          <abbr key={long} title={long}>
            {court}
          </abbr>
        ))}
        {Array.from({ length: avant }, (_, i) => (
          <span key={`v${i}`} />
        ))}
        {Array.from({ length: jours }, (_, i) => {
          const j = i + 1;
          const classes = [parJour.has(j) && 's', parJour.get(j) && 'pr', j === now.getDate() && 'auj'].filter(Boolean).join(' ');
          return (
            <span key={j} className={classes || undefined} data-jour={j}>
              <i />
            </span>
          );
        })}
      </div>
      {!vide && (
        <p className="legende" aria-hidden="true">
          <span>
            <i />
            Séance
          </span>
          <span>
            <i />
            Avec un PR
          </span>
        </p>
      )}
    </section>
  );
}
