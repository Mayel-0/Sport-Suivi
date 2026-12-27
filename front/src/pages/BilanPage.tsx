import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router';
import { apiGet, type Suggestion } from '../api';
import { Corps2D } from '../ui/Corps2D';
import { Etape } from '../ui/Etape';
import { Etoiles } from '../ui/Etoiles';
import { Feuille } from '../ui/Feuille';
import { Icon } from '../ui/Icon';
import { createSaved, deleteSaved, rememberBilanSaved, savedFromWorkout, startSuggestedWorkout } from '../workout/actions';
import { calculerBilan, detailMuscle, ECHELLE, titreTrophees, type Bilan } from '../workout/bilan';
import { formatDay, formatSet } from '../workout/format';
import type { LocalWorkout } from '../workout/store';
import { useLocalState } from '../workout/useLocalState';
import { useOnline } from '../workout/useOnline';

const MINUTE_MS = 60_000;
/** Machines proposées en complément : deux, une dizaine de minutes (maquette bilan.html). */
const COMPLEMENT_MACHINES = 2;

const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 ? 's' : ''}`;

/**
 * Bilan de fin de séance (bilan.html, MAEL-478 E). Les muscles travaillés sont en rouge, d'autant
 * plus soutenu qu'ils l'ont été sur plus de machines ; les autres en gris. Lu sur le téléphone.
 */
export function BilanPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const local = useLocalState();
  const bilan = local?.bilan;
  if (!local) return null;
  if (!bilan || bilan.workout.id !== id) {
    return (
      <Etape
        titre="Bilan"
        onRetour={() => navigate('/', { replace: true })}
        retour="Revenir à l’accueil"
        action={
          <Link className="btn btn--action" to={id ? `/historique/${id}` : '/historique'}>
            Voir la séance
          </Link>
        }
      >
        <p className="etape__note">Le bilan n’est gardé que pour la dernière séance terminée sur ce téléphone.</p>
      </Etape>
    );
  }
  return <BilanSeance workout={bilan.workout} finishedAt={bilan.finishedAt} savedId={bilan.savedId} />;
}

/** Deux écrans : ce que tu as fait (durée, machines, séries, PR), puis les muscles travaillés. */
function BilanSeance({ workout, finishedAt, savedId }: { workout: LocalWorkout; finishedAt: string; savedId?: string }) {
  const navigate = useNavigate();
  // Le 2e écran a son entrée d'historique : le retour du téléphone revient au résumé au lieu de quitter le bilan.
  const location = useLocation();
  const vue = (location.state as { vue?: string } | null)?.vue === 'muscles' ? 'muscles' : 'resume';
  const b = calculerBilan(workout);
  const minutes = Math.max(0, Math.round((new Date(finishedAt).getTime() - new Date(workout.startedAt).getTime()) / MINUTE_MS));
  const series = workout.exercises.reduce((n, e) => n + e.sets.filter((s) => !s.isWarmup).length, 0);
  const titre = titreTrophees(b.trophees);
  if (vue === 'muscles') {
    return (
      <Etape
        key="muscles"
        titre="Muscles travaillés"
        etape={2}
        total={2}
        onRetour={() => navigate(-1)}
        className="ecran-bilan"
        action={
          <Link className="btn btn--action" to="/" replace>
            Fermer
          </Link>
        }
      >
        <Muscles bilan={b} />
        <Complement workout={workout} />
      </Etape>
    );
  }
  return (
    <Etape
      key="resume"
      titre="Séance finie"
      etape={1}
      total={2}
      onRetour={() => navigate('/', { replace: true })}
      retour="Fermer le bilan"
      className="ecran-bilan"
      action={<ActionsBas workout={workout} savedId={savedId} onSuite={() => navigate(location.pathname, { state: { vue: 'muscles' } })} />}
    >
      <p className="bilan__nom">{workout.title ?? 'Séance libre'}</p>
      <dl className="bilan__chiffres">
        <Chiffre valeur={minutes} mot="minute" />
        <Chiffre valeur={b.machines} mot="machine" />
        <Chiffre valeur={series} mot="série" />
      </dl>
      {b.trophees.length > 0 && (
        <section className="trophees or" aria-labelledby="titre-trophees">
          <h2 id="titre-trophees">
            <Icon name="etoile" />
            {titre}
          </h2>
          <ul>
            {b.trophees.map((t) => (
              <li key={t.machine}>
                <span>
                  {t.machine}
                  {t.type === 'objectif' && <small> objectif atteint</small>}
                </span>{' '}
                <b>{t.valeur}</b>
              </li>
            ))}
          </ul>
          <Etoiles />
        </section>
      )}
    </Etape>
  );
}

function Chiffre({ valeur, mot }: { valeur: number; mot: string }) {
  return (
    <div>
      <dt>{valeur > 1 ? `${mot}s` : mot}</dt>
      <dd>{valeur}</dd>
    </div>
  );
}

/** Corps face et dos, échelle chiffrée, détail par muscle : la couleur ne porte jamais l'information seule. */
function Muscles({ bilan }: { bilan: Bilan }) {
  const niveaux = Object.fromEntries(bilan.muscles.map((m) => [m.slug, m.niveau]));
  const resume = bilan.muscles.length
    ? `${bilan.muscles.map((m) => `${m.nom} : ${detailMuscle(m)}`).join(' ; ')}. Le reste n’a pas travaillé.`
    : 'Aucun muscle travaillé.';
  return (
    <>
      <section className="muscles" aria-label="Muscles travaillés">
        <div className="carte" role="img" aria-label={`Corps de face et de dos. ${resume}`}>
          <Corps2D principal={[]} niveaux={niveaux} legendes className="corps" />
        </div>
        <div className="echelle">
          <p id="titre-echelle">Nombre de machines (secondaire = 0,5)</p>
          <ol aria-labelledby="titre-echelle">
            {ECHELLE.map((label, n) => (
              <li key={label}>
                <i className={`teinte teinte--${n}`} />
                {label}
              </li>
            ))}
          </ol>
        </div>
      </section>
      <details className="detail plus">
        <summary>Détail par muscle</summary>
        <ul aria-label="Détail par muscle">
          {bilan.muscles.map((m) => (
            <li key={m.slug}>
              <i className={`teinte teinte--${m.niveau}`} />
              <span>
                {m.nom} <small>{detailMuscle(m)}</small>
              </span>{' '}
              <b>{String(m.score).replace('.', ',')}</b>
            </li>
          ))}
          {bilan.oublies.length > 0 && (
            <li className="oublie">
              <i className="teinte teinte--0" />
              <span>
                Pas travaillés <small>{bilan.oublies.join(', ')}</small>
              </span>{' '}
              <b>0</b>
            </li>
          )}
        </ul>
        {bilan.sansMuscles > 0 && <p className="detail__note">{pluriel(bilan.sansMuscles, 'machine')} sans muscles connus sur le téléphone (ajoutée hors ligne).</p>}
      </details>
    </>
  );
}

/**
 * Complément facultatif : un lien discret, jamais une feuille qui s'ouvre seule. Le groupe le moins
 * travaillé sur les dernières séances (proposition du serveur), deux machines. En ligne seulement.
 */
function Complement({ workout }: { workout: LocalWorkout }) {
  const navigate = useNavigate();
  const online = useOnline();
  const [ouvert, setOuvert] = useState(false);
  const query = useQuery({ queryKey: ['bilan', 'complement', workout.id], queryFn: () => apiGet<Suggestion>('/workouts/suggestion'), enabled: online, retry: false });
  const s = query.data;
  const machines = (s?.exercises ?? []).slice(0, COMPLEMENT_MACHINES);
  // Rien d'utile si la proposition retombe sur le groupe qu'on vient de faire.
  if (!s?.split || !machines.length || s.split.name === workout.title) return null;
  const split = s.split;
  const nom = split.name.toLowerCase();
  return (
    <div className="complement">
      <button className="lien" type="button" onClick={() => setOuvert(true)}>
        Un complément pour {nom}&nbsp;?
      </button>
      {ouvert && (
        <Feuille titre={'Un complément\u00a0?'} onFermer={() => setOuvert(false)}>
          <p>{s.reason}</p>
          <ul>
            {machines.map((m) => (
              <li key={m.id} className="machine">
                <span className="machine__nom">{m.name}</span>
                {m.last ? <b className="machine__perf">{formatSet(m.last, m.kind)}</b> : <span className="machine__perf machine__perf--neuf">Première fois</span>}
              </li>
            ))}
          </ul>
          <div className="feuille__actions">
            <button
              className="btn btn--action"
              type="button"
              onClick={async () => {
                const started = await startSuggestedWorkout(machines, split);
                navigate(`/seance/${started.id}`, { replace: true });
              }}
            >
              Commencer avec ces {machines.length} machines
            </button>
            <button className="btn btn--neutre" type="button" onClick={() => setOuvert(false)}>
              Non merci
            </button>
          </div>
        </Feuille>
      )}
    </div>
  );
}

/** « Garder » (range la séance dans Mes séances, une seconde fois la retire) et la suite du bilan. */
function ActionsBas({ workout, savedId, onSuite }: { workout: LocalWorkout; savedId?: string; onSuite: () => void }) {
  const dejaGardee = !!workout.savedWorkoutId;
  const garde = dejaGardee || !!savedId;
  const basculer = async () => {
    if (dejaGardee) return;
    if (savedId) {
      await deleteSaved(savedId);
      await rememberBilanSaved(undefined);
      return;
    }
    const name = workout.title ?? `Séance du ${formatDay(workout.startedAt)}`;
    await rememberBilanSaved(await createSaved({ name, exercises: savedFromWorkout(workout), fromWorkoutId: workout.id }));
  };
  return (
    <>
      <button className="btn garder" type="button" aria-pressed={garde} disabled={dejaGardee} onClick={() => void basculer()}>
        <Icon name="etoile" />
        {garde ? 'Gardée' : 'Garder'}
      </button>
      <button className="btn btn--action" type="button" onClick={onSuite}>
        Voir les muscles
      </button>
    </>
  );
}
