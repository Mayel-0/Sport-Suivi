import { useQuery } from '@tanstack/react-query';
import { historyWithLocal, offlineView, packUpdatedAt } from '../offline/pack';
import { Link } from 'react-router';
import { apiGet, loadErrorText, type WorkoutPage } from '../api';
import { useWorkoutHistory } from '../history/queries';
import { Alerte } from '../ui/Alerte';
import { Sq, useModeSquelette, ZoneSquelette } from '../ui/Squelette';
import { MarqueOr } from '../ui/Etoiles';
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

/** Gabarit du chargement (historique.html, état « chargement ») : 8 séances, textes en barres. */
const SEANCES_FACTICES: Item[] = (
  [
    [19, 'Pecs / triceps'],
    [16, 'Jambes'],
    [13, 'Dos / biceps'],
    [11, 'Pecs / triceps'],
    [9, 'Épaules / abdos'],
    [6, 'Jambes'],
    [4, 'Dos / biceps'],
    [2, 'Pecs / triceps'],
  ] as const
).map(([jour, name]) => ({
  id: `factice-${jour}`,
  startedAt: `2026-12-${String(jour).padStart(2, '0')}T18:00:00`,
  finishedAt: `2026-12-${String(jour).padStart(2, '0')}T19:00:00`,
  note: null,
  exerciseCount: 4,
  split: { slug: 'push', name },
  hasPr: false,
}));

/** Séances passées : le mois en points (un par jour), puis la liste, la plus récente d'abord. */
export function HistoryPage() {
  const { data, error, isPending, refetch, fetchNextPage, hasNextPage, isFetchingNextPage } = useWorkoutHistory();
  const workouts = isPending ? SEANCES_FACTICES : (data?.pages.flatMap((p) => p.items) ?? []);
  const mode = useModeSquelette(isPending);

  return (
    <Page title="Historique" className="ecran-historique" squelette={{ mode, libelle: 'Chargement de l’historique' }}>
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
      {(isPending || data) && (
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
              <ol aria-label="Séances passées" key={isPending ? 'squelette' : 'liste'}>
                {workouts.map((w) => (
                  <SeanceLigne key={w.id} workout={w} />
                ))}
              </ol>
              {hasNextPage && (
                <button
                  className="btn btn--neutre plus"
                  type="button"
                  onClick={() => fetchNextPage()}
                  disabled={isFetchingNextPage}
                  aria-busy={isFetchingNextPage || undefined}
                >
                  Voir plus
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
      {/* Le nombre d'exercices sert au gabarit du détail pendant son chargement. */}
      <Link to={`/historique/${w.id}`} state={{ exercices: w.exerciseCount }}>
        <time dateTime={w.startedAt}>
          <Sq>{d.getDate()}</Sq>{' '}
          <small>
            <Sq>
              {jour} {mois}
            </Sq>
          </small>
        </time>{' '}
        <span>
          <Sq>
            {w.split?.name ?? 'Séance libre'}
            {!w.finishedAt && <> <small>en cours</small></>}
          </Sq>
        </span>{' '}
        {w.hasPr && (
          <MarqueOr>
            PR<span className="visuellement-cache"> battu</span>
          </MarqueOr>
        )}
      </Link>
    </li>
  );
}

/** Mois en cours : gros point rouge les jours de séance, anneau si un PR, contour aujourd'hui. */
function Mois({ vide }: { vide: boolean }) {
  const now = new Date();
  const debut = new Date(now.getFullYear(), now.getMonth(), 1);
  const { data, isPending } = useQuery({
    queryKey: ['workouts', 'month', debut.toISOString()],
    queryFn: async () => historyWithLocal(await apiGet<WorkoutPage>(`/workouts?from=${encodeURIComponent(debut.toISOString())}&limit=${MONTH_MAX}`)),
    initialData: () => moisLocal(debut),
    initialDataUpdatedAt: packUpdatedAt,
  });
  // Points par jour, mais le compte est celui des séances : deux séances le même jour font 2.
  const duMois = (data?.items ?? []).filter((w) => new Date(w.startedAt).getMonth() === debut.getMonth());
  const parJour = new Map<number, boolean>();
  for (const w of duMois) {
    const jour = new Date(w.startedAt).getDate();
    parJour.set(jour, (parJour.get(jour) ?? false) || w.hasPr);
  }
  const jours = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const avant = (debut.getDay() + 6) % 7; // lundi en premier
  const nom = debut.toLocaleDateString('fr-FR', { month: 'long' });
  const titre = nom.charAt(0).toUpperCase() + nom.slice(1);
  const n = duMois.length;
  const prs = duMois.filter((w) => w.hasPr).length;
  const derniere = n ? Math.max(...parJour.keys()) : null;
  const mode = useModeSquelette(isPending);
  const resume = !data
    ? `${titre} : chargement`
    : n
      ? `${titre} : ${n} ${n > 1 ? 'séances' : 'séance'}${prs ? `, dont ${prs} avec un PR` : ''}. Dernière le ${derniere}.`
      : `${titre} : aucune séance`;

  return (
    <section className="mois" aria-labelledby="mois-titre">
      <div className="mois__tete">
        <h2 id="mois-titre">{titre}</h2>
        <ZoneSquelette value={mode}>
          {isPending ? (
            <p>
              <Sq>8 séances</Sq>
            </p>
          ) : (
            n > 0 && (
              <p>
                <Sq>{n > 1 ? `${n} séances` : '1 séance'}</Sq>
              </p>
            )
          )}
        </ZoneSquelette>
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

/**
 * Séances du mois d'après le paquet hors ligne, seulement s'il couvre tout le mois (toutes les séances
 * du compte, ou la plus ancienne gardée avant le 1er) : sinon le calendrier dirait moins que la vérité.
 */
function moisLocal(debut: Date): WorkoutPage | undefined {
  const recent = offlineView()?.recent;
  if (!recent?.items.length) return recent;
  const oldest = recent.items.at(-1)!;
  const complet = recent.items.length >= recent.total || new Date(oldest.startedAt) < debut;
  if (!complet) return undefined;
  const items = recent.items.filter((w) => new Date(w.startedAt) >= debut);
  return { items, total: items.length };
}
