import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { ApiError, loadErrorText, type Exercise, type ExerciseKind, type ExerciseStats, type Muscle } from '../api';
import { useExercise, useExerciseStats } from '../catalog';
import { Alerte } from '../ui/Alerte';
import { Bas } from '../ui/Bas';
import { CorpsFiche } from '../ui/CorpsFiche';
import type { TrameOptions } from '../ui/dessinTrame';
import { Icon } from '../ui/Icon';
import { enChargement, Sq, StatutChargement, useModeSquelette, ZoneSquelette, type ModeSquelette } from '../ui/Squelette';
import { Trame } from '../ui/Trame';
import { addExercise, startWorkout } from '../workout/actions';
import { formatDay, formatKg, formatSet } from '../workout/format';
import { MarqueOr } from '../ui/Etoiles';
import { CranMachine } from './CranMachine';
import { isBetter } from '../workout/records';
import { useLocalState } from '../workout/useLocalState';
import { NOM_COURT } from '../muscles';
import { Page } from './Page';

const nom = (m: Muscle) => NOM_COURT[m.slug] ?? m.name;
const NOM_LONG = 20;
/** Fin de la trame avant la colonne de texte (.infos à 56 %) : « Principal » reste sur fond uni. */
const TRAME_FIN = 0.54;
const TRAME_FONDU = 0.06;
/** Trame validée : longue à gauche derrière le corps, aucun point sous le texte, ombre sous les pieds. */
const TRAME_FICHE: TrameOptions = {
  portee: (x, w) => Math.min(1, Math.max(0, (TRAME_FIN - x / w) / TRAME_FONDU)) * 135,
  pieds: { x: 0.28, rx: 0.25, bas: 16, ry: 26 },
};

const muscle = (slug: string, name: string): Muscle => ({ slug, name });
/** Gabarit du chargement (fiche-machine.html, état « chargement ») : textes d'exemple, corps neutre. */
const EXERCICE_FACTICE: Exercise = {
  id: -1,
  name: 'Presse pectorale',
  originalName: null,
  equipment: null,
  equipmentName: 'Machine',
  kind: 'weighted',
  isCustom: false,
  primaryMuscles: [muscle('chest', 'Pecs')],
  secondaryMuscles: [muscle('shoulders', 'Épaules'), muscle('triceps', 'Triceps')],
  portions: [],
};
const perf = (workoutId: string, date: string, weightKg: number, reps: number[]) => ({
  workoutId,
  date,
  sets: reps.map((r) => ({ weightKg, reps: r })),
  best: { weightKg, reps: Math.max(...reps) },
});
const HISTORIQUE_FACTICE = [
  perf('a', '2026-12-19', 60, [8, 8, 7]),
  perf('b', '2026-12-12', 60, [7, 7, 6]),
  perf('c', '2026-12-05', 57.5, [8, 8, 7, 6]),
  perf('d', '2026-12-02', 65, [5, 4, 4]),
];
const STATS_FACTICES: ExerciseStats = {
  last: HISTORIQUE_FACTICE[0],
  pr: { workoutId: 'd', date: '2026-12-02', weightKg: 65, reps: 5 },
  e1rm: { workoutId: 'd', date: '2026-12-02', weightKg: 65, reps: 5, valueKg: 75.8 },
  history: HISTORIQUE_FACTICE,
};

/** Fiche machine : corps (3D à la demande, 2D sinon), dernière fois, PR et historique. */
export function ExercisePage() {
  const { id } = useParams();
  const { data: exercise, error, isPending, refetch } = useExercise(id);

  if (isPending) return <Fiche exercise={EXERCICE_FACTICE} enAttente />;
  const notFound = error instanceof ApiError && error.status === 404;
  // Machine gardée sur le téléphone : un nouvel essai raté (réseau faible) ne la cache pas.
  if (error && (!exercise || notFound)) {
    return (
      <Page title={notFound ? 'Exercice introuvable' : 'Fiche machine'} avant={<RetourCatalogue />}>
        {notFound ? (
          <p className="etat">Cet exercice n’existe pas ou n’est pas dans ton catalogue.</p>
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
  return <Fiche exercise={exercise} />;
}

function RetourCatalogue({ className = 'btn-ico tete__retour' }: { className?: string }) {
  return (
    <Link className={className} to="/exercices" aria-label="Retour au catalogue">
      <Icon name="retour" />
    </Link>
  );
}

/** enAttente : l'exercice n'est pas arrivé, la fiche montre son gabarit (même composant, pas de remontage). */
function Fiche({ exercise, enAttente = false }: { exercise: Exercise; enAttente?: boolean }) {
  const stats = useExerciseStats(enAttente ? undefined : exercise.id);
  const modeFiche = useModeSquelette(enAttente);
  const modePerf = useModeSquelette(enAttente || stats.isPending);
  const perfEnAttente = enAttente || stats.isPending;
  const [choisi, setChoisi] = useState<string | null>(null);
  const [troisD, setTroisD] = useState(false);
  // Corps neutre tant que l'exercice n'est pas là.
  const principal = enAttente ? [] : exercise.primaryMuscles.map((m) => m.slug);
  const secondaires = enAttente ? [] : exercise.secondaryMuscles.map((m) => m.slug);
  const tous = [...exercise.primaryMuscles, ...exercise.secondaryMuscles];

  const touche = (() => {
    const m = tous.find((x) => x.slug === choisi);
    if (!m) return troisD ? 'Glisse pour tourner' : 'Touche un muscle';
    return `${nom(m)}, ${principal.includes(m.slug) ? 'muscle principal' : 'muscle secondaire'}`;
  })();
  const couleurs = [
    exercise.primaryMuscles.length && `${exercise.primaryMuscles.map(nom).join(', ')} en rouge vif`,
    exercise.secondaryMuscles.length && `${exercise.secondaryMuscles.map(nom).join(', ')} en rouge foncé`,
  ].filter(Boolean);
  const description = `Corps ${troisD ? 'en 3D' : 'de face ou de dos'}${couleurs.length ? ` : ${couleurs.join(', ')}` : ''}`;

  return (
    <div className="ecran-fiche" aria-busy={enChargement(modePerf) || undefined}>
      <StatutChargement mode={modePerf} libelle="Chargement de la fiche" />
      <ZoneSquelette value={modeFiche}>
      <section className={exercise.name.length > NOM_LONG ? 'fiche fiche--long zone-rouge' : 'fiche zone-rouge'} aria-labelledby="fiche-titre">
        <div className="zone-rouge__aplat" />
        <Trame reglage={TRAME_FICHE} />
        <RetourCatalogue className="btn-ico retour" />
        <CorpsFiche
          principal={principal}
          secondaires={secondaires}
          choisi={choisi}
          onToucher={(code) => setChoisi(code && tous.some((m) => m.slug === code) ? code : null)}
          onMode={setTroisD}
          description={description}
          enAttente={enAttente}
        />
        {/* Nouveau bloc à l'arrivée : le texte est remplacé (fondu), pas déplacé, même si le nom est plus long. */}
        <div className="infos" inert={enAttente} key={enAttente ? 'gabarit' : 'fiche'}>
          <h1 id="fiche-titre">
            <Sq rouge>{exercise.name}</Sq>
          </h1>
          <div className="muscles">
            <MuscleGroup titre="Principal" couleur="principal" muscles={exercise.primaryMuscles} choisi={choisi} onChoisir={setChoisi} />
            <MuscleGroup titre="Secondaires" couleur="secondaire" muscles={exercise.secondaryMuscles} choisi={choisi} onChoisir={setChoisi} />
          </div>
          {exercise.portions.length > 0 && (
            <p className="fiche__faisceaux">
              Faisceaux&nbsp;: {exercise.portions.map((p) => (p.role === 'primary' ? p.name : `${p.name} (secondaire)`)).join(', ')}
            </p>
          )}
          <p className="touche" role="status">
            {touche}
          </p>
        </div>
      </section>
      </ZoneSquelette>

      {stats.error && !stats.data ? (
        <div className="fiche__alerte">
          <Alerte
            bloc
            action={
              <button type="button" onClick={() => stats.refetch()}>
                Réessayer
              </button>
            }
          >
            Performances indisponibles. {loadErrorText(stats.error)}
          </Alerte>
        </div>
      ) : (
        <Perf key={perfEnAttente ? 'perf-gabarit' : 'perf'} stats={perfEnAttente ? STATS_FACTICES : stats.data} exercise={exercise} mode={modePerf} />
      )}
      <p className="fiche__note" key={perfEnAttente ? 'note-gabarit' : 'note'}>
        <ZoneSquelette value={modeFiche}>
          <Sq>{[exercise.equipmentName, exercise.isCustom && 'ma machine'].filter(Boolean).join(' · ')}</Sq>
        </ZoneSquelette>
      </p>
      {!perfEnAttente && stats.data && exercise.kind === 'weighted' && <CranMachine exerciseId={exercise.id} stats={stats.data} />}
      {perfEnAttente ? (
        <Historique key="historique-gabarit" stats={STATS_FACTICES} exercise={exercise} mode={modePerf} />
      ) : (
        stats.data && <Historique stats={stats.data} exercise={exercise} mode={modePerf} />
      )}
      <Bas action={<AjouterALaSeance exercise={exercise} enAttente={enAttente} />} />
    </div>
  );
}

interface MuscleGroupProps {
  titre: string;
  couleur: 'principal' | 'secondaire';
  muscles: Muscle[];
  choisi: string | null;
  onChoisir: (slug: string) => void;
}

function MuscleGroup({ titre, couleur, muscles, choisi, onChoisir }: MuscleGroupProps) {
  if (!muscles.length) return null;
  return (
    <div>
      <h2>
        <i className={`pastille pastille--${couleur}`} aria-hidden="true" />
        {titre}
      </h2>
      {muscles.map((m) => (
        <button key={m.slug} type="button" aria-pressed={choisi === m.slug} onClick={() => onChoisir(m.slug)}>
          <Sq>{nom(m)}</Sq>
        </button>
      ))}
    </div>
  );
}

/** Colonne étroite de l'historique : « 60 × 8 » pour une charge ; le poids du corps garde son texte. */
const courte = (texte: string, kind: ExerciseKind) => (kind === 'weighted' ? texte.replace(' kg', '') : texte);

/** Valeur en gros : kg pour une charge, reps au poids du corps, « + 5 kg » avec un lest. */
function Valeur({ kg, reps, kind }: { kg: number | null; reps: number; kind: ExerciseKind }) {
  const lest = kind === 'bodyweight';
  return kg === null || (lest && kg === 0) ? (
    <p className="perf__val">
      <Sq>
        {reps} <small>reps</small>
      </Sq>
    </p>
  ) : (
    <p className="perf__val">
      <Sq>
        {lest && '+ '}
        {formatKg(kg).replace(' kg', '')} <small>kg</small>
      </Sq>
    </p>
  );
}

interface PerfProps {
  stats: ExerciseStats | undefined;
  exercise: Exercise;
  mode: ModeSquelette;
}

function Perf({ stats, exercise, mode }: PerfProps) {
  const last = stats?.last;
  const pr = stats?.pr;
  return (
    <ZoneSquelette value={mode}>
      <section className="perf" aria-label="Repères" inert={enChargement(mode)}>
        <div className="perf__bloc perf__bloc--derniere">
          <h2>
            Dernière fois{' '}
            {last && (
              <span>
                <Sq>{formatDay(last.date)}</Sq>
              </span>
            )}
          </h2>
          {last ? (
            <>
              <Valeur kg={last.best.weightKg} reps={last.best.reps} kind={exercise.kind} />
              <p className="perf__detail">
                <Sq>{exercise.kind === 'bodyweight' ? last.sets.map((s) => s.reps).join(', ') : `${last.sets.map((s) => s.reps).join(', ')} reps`}</Sq>
              </p>
            </>
          ) : (
            <p className="perf__vide">Première fois</p>
          )}
        </div>
        <div className="perf__bloc perf__bloc--pr">
          <h2>
            PR{' '}
            {pr && (
              <span>
                <Sq>{formatDay(pr.date)}</Sq>
              </span>
            )}
          </h2>
          {pr ? (
            <>
              <Valeur kg={pr.weightKg} reps={pr.reps} kind={exercise.kind} />
              {pr.weightKg !== null && (
                <p className="perf__detail">
                  <Sq>{exercise.kind === 'bodyweight' ? `Poids du corps, ${pr.reps} reps` : `${pr.reps} reps`}</Sq>
                </p>
              )}
              {exercise.kind === 'weighted' && stats?.e1rm && (
                <p className="perf__detail">
                  <Sq>1RM estimé {formatKg(stats.e1rm.valueKg)}</Sq>
                </p>
              )}
            </>
          ) : (
            <p className="perf__vide">Première fois</p>
          )}
        </div>
      </section>
    </ZoneSquelette>
  );
}

function Historique({ stats, exercise, mode }: { stats: ExerciseStats; exercise: Exercise; mode: ModeSquelette }) {
  if (!stats.history.length) return null;
  return (
    <ZoneSquelette value={mode}>
    <section className="historique" aria-labelledby="fiche-historique" inert={enChargement(mode)}>
      <h2 id="fiche-historique">Historique</h2>
      <table>
        <thead>
          <tr>
            <th scope="col">Date</th>
            <th scope="col">Meilleure série</th>
            <th scope="col" className="droite">
              Séries
            </th>
          </tr>
        </thead>
        <tbody>
          {stats.history.map((h) => {
            const best = h.sets.reduce((a, b) => (isBetter(exercise.kind, b, a) ? b : a));
            const isPr = h.workoutId === stats.pr?.workoutId;
            return (
              <tr key={h.workoutId}>
                <td>
                  <Sq>
                    <Link to={`/historique/${h.workoutId}`}>{formatDay(h.date)}</Link>
                  </Sq>
                </td>
                <td>
                  <Sq>{courte(formatSet(isPr && stats.pr ? stats.pr : best, exercise.kind), exercise.kind)}</Sq>
                  {isPr && (
                    <>
                      {' '}
                      <MarqueOr>PR</MarqueOr>
                    </>
                  )}
                </td>
                <td className="droite">
                  <Sq>{h.sets.length}</Sq>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
    </ZoneSquelette>
  );
}

/** Ajoute l'exercice à la séance en cours, ou en commence une avec lui. */
function AjouterALaSeance({ exercise, enAttente }: { exercise: Exercise; enAttente: boolean }) {
  const local = useLocalState();
  const navigate = useNavigate();
  const [failed, setFailed] = useState(false);
  const deja = local?.active?.exercises.some((e) => e.exerciseId === exercise.id);
  const ajouter = async () => {
    if (enAttente) return; // exercice pas encore arrivé
    setFailed(false);
    try {
      const workout = local?.active ?? (await startWorkout());
      if (!deja) await addExercise(exercise);
      navigate(`/seance/${workout.id}`);
    } catch {
      setFailed(true);
    }
  };
  return (
    <>
      {failed && (
        <Alerte bloc>Exercice non ajouté&nbsp;: le téléphone n’a pas pu l’enregistrer. Réessaie.</Alerte>
      )}
      <button className="btn btn--action" type="button" onClick={() => void ajouter()} disabled={!local} aria-disabled={enAttente || undefined}>
        {deja ? 'Voir dans la séance' : 'Ajouter à la séance'}
      </button>
    </>
  );
}
