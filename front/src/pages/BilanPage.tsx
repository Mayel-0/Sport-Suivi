import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { apiGet, type Suggestion } from '../api';
import { Bas } from '../ui/Bas';
import { Corps2D } from '../ui/Corps2D';
import { Etoiles, MarqueOr } from '../ui/Etoiles';
import { Feuille } from '../ui/Feuille';
import { Icon } from '../ui/Icon';
import { Trame } from '../ui/Trame';
import type { TrameOptions } from '../ui/dessinTrame';
import { createSaved, deleteSaved, rememberBilanSaved, savedFromWorkout, startSuggestedWorkout } from '../workout/actions';
import { calculerBilan, detailMuscle, ECHELLE, titreTrophees, type Bilan } from '../workout/bilan';
import { formatDay, formatSet } from '../workout/format';
import type { LocalWorkout } from '../workout/store';
import { useLocalState } from '../workout/useLocalState';
import { useOnline } from '../workout/useOnline';

const TRAME_BILAN: TrameOptions = { portee: () => 26, rMax: 5.6, gris: false };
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
  const local = useLocalState();
  const bilan = local?.bilan;
  if (!local) return null;
  if (!bilan || bilan.workout.id !== id) {
    return (
      <div className="ecran-bilan">
        <Entete titre="Bilan" />
        <p className="etat">Le bilan n’est gardé que pour la dernière séance terminée sur ce téléphone.</p>
        <Bas nav={false} action={<Link className="btn btn--action" to={id ? `/historique/${id}` : '/historique'}>Voir la séance</Link>} />
      </div>
    );
  }
  return <BilanSeance workout={bilan.workout} finishedAt={bilan.finishedAt} savedId={bilan.savedId} />;
}

function Entete({ titre, children }: { titre: string; children?: React.ReactNode }) {
  return (
    <header className="tete zone-rouge">
      <div className="zone-rouge__aplat" />
      <Trame reglage={TRAME_BILAN} />
      <div className="zone-rouge__haut" />
      <h1>{titre}</h1>
      {children}
    </header>
  );
}

function BilanSeance({ workout, finishedAt, savedId }: { workout: LocalWorkout; finishedAt: string; savedId?: string }) {
  const b = calculerBilan(workout);
  const minutes = Math.max(0, Math.round((new Date(finishedAt).getTime() - new Date(workout.startedAt).getTime()) / MINUTE_MS));
  const titre = titreTrophees(b.trophees);
  return (
    <div className="ecran-bilan">
      <Entete titre="Séance finie">
        <p>
          {workout.title ?? 'Séance libre'} · {minutes} min · {pluriel(b.machines, 'machine')}
        </p>
        {titre && (
          <p>
            <MarqueOr>{titre}</MarqueOr>
          </p>
        )}
      </Entete>
      <Muscles bilan={b} />
      <Complement workout={workout} />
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
                </span>
                <b>{t.valeur}</b>
              </li>
            ))}
          </ul>
          <Etoiles />
        </section>
      )}
      <Bas nav={false} action={<ActionsBas workout={workout} savedId={savedId} />} />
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
      <section className="muscles" aria-labelledby="titre-muscles">
        <h2 id="titre-muscles">Muscles travaillés</h2>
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
      <section className="detail" aria-label="Détail par muscle">
        <ul>
          {bilan.muscles.map((m) => (
            <li key={m.slug}>
              <i className={`teinte teinte--${m.niveau}`} />
              <span>
                {m.nom}
                <small>{detailMuscle(m)}</small>
              </span>
              <b>{String(m.score).replace('.', ',')}</b>
            </li>
          ))}
          {bilan.oublies.length > 0 && (
            <li className="oublie">
              <i className="teinte teinte--0" />
              <span>
                Pas travaillés
                <small>{bilan.oublies.join(', ')}</small>
              </span>
              <b>0</b>
            </li>
          )}
        </ul>
        {bilan.sansMuscles > 0 && <p className="detail__note">{pluriel(bilan.sansMuscles, 'machine')} sans muscles connus sur le téléphone (ajoutée hors ligne).</p>}
      </section>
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

/** « Garder » (range la séance dans Mes séances, une seconde fois la retire) et « Fermer ». */
function ActionsBas({ workout, savedId }: { workout: LocalWorkout; savedId?: string }) {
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
      <Link className="btn btn--action" to="/" replace>
        Fermer
      </Link>
    </>
  );
}
