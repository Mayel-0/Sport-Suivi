import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { ApiError, loadErrorText, type Exercise, type ExerciseStats, type Muscle } from '../api';
import { useExercise, useExerciseStats } from '../catalog';
import { Alerte } from '../ui/Alerte';
import { Bas } from '../ui/Bas';
import { CorpsFiche } from '../ui/CorpsFiche';
import type { TrameOptions } from '../ui/dessinTrame';
import { Icon } from '../ui/Icon';
import { Trame } from '../ui/Trame';
import { addExercise, startWorkout } from '../workout/actions';
import { formatDay, formatKg, formatSet } from '../workout/format';
import { isBetter } from '../workout/records';
import { useLocalState } from '../workout/useLocalState';
import { Page } from './Page';

/** Noms courts de la maquette, sinon le nom du catalogue. */
export const NOM_COURT: Record<string, string> = {
  chest: 'Pecs', shoulders: 'Épaules', biceps: 'Biceps', triceps: 'Triceps', forearms: 'Avant-bras', traps: 'Trapèzes',
  lats: 'Grand dorsal', lower_back: 'Lombaires', abs: 'Abdos', glutes: 'Fessiers', quads: 'Quadriceps', hamstrings: 'Ischios',
  adductors: 'Adducteurs', abductors: 'Abducteurs', calves: 'Mollets',
};
const nom = (m: Muscle) => NOM_COURT[m.slug] ?? m.name;
const NOM_LONG = 20;
/** Trame validée : longue à gauche derrière le corps, courte sous le texte, ombre sous les pieds. */
const TRAME_FICHE: TrameOptions = {
  portee: (x, w) => (x < w * 0.5 ? 1 : Math.max(innerHeight <= 860 ? 0.14 : 0.3, 1 - (x / w - 0.5) * 5)) * 135,
  pieds: { x: 0.28, rx: 0.25, bas: 16, ry: 26 },
};

/** Fiche machine : corps (3D à la demande, 2D sinon), dernière fois, PR et historique. */
export function ExercisePage() {
  const { id } = useParams();
  const { data: exercise, error, isPending, refetch } = useExercise(id);

  if (isPending) {
    return (
      <Page title="Fiche machine" avant={<RetourCatalogue />}>
        <p className="etat" role="status">
          Chargement…
        </p>
      </Page>
    );
  }
  if (error) {
    const notFound = error instanceof ApiError && error.status === 404;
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

function Fiche({ exercise }: { exercise: Exercise }) {
  const stats = useExerciseStats(exercise.id);
  const [choisi, setChoisi] = useState<string | null>(null);
  const [troisD, setTroisD] = useState(false);
  const principal = exercise.primaryMuscles.map((m) => m.slug);
  const secondaires = exercise.secondaryMuscles.map((m) => m.slug);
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
    <div className="ecran-fiche">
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
        />
        <div className="infos">
          <h1 id="fiche-titre">{exercise.name}</h1>
          <div className="muscles">
            <MuscleGroup titre="Principal" couleur="principal" muscles={exercise.primaryMuscles} choisi={choisi} onChoisir={setChoisi} />
            <MuscleGroup titre="Secondaires" couleur="secondaire" muscles={exercise.secondaryMuscles} choisi={choisi} onChoisir={setChoisi} />
          </div>
          <p className="touche" role="status">
            {touche}
          </p>
        </div>
      </section>

      {stats.error ? (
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
        <Perf stats={stats.data} exercise={exercise} loading={stats.isPending} />
      )}
      <p className="fiche__note">
        {[exercise.equipmentName, exercise.isCustom && 'ma machine'].filter(Boolean).join(' · ')}
        {exercise.originalName && (
          <>
            {exercise.equipmentName || exercise.isCustom ? ' · ' : ''}
            <span lang="en">{exercise.originalName}</span>
          </>
        )}
      </p>
      {stats.data && <Historique stats={stats.data} exercise={exercise} />}
      <Bas action={<AjouterALaSeance exercise={exercise} />} />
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
          {nom(m)}
        </button>
      ))}
    </div>
  );
}

/** Valeur en gros : kg pour une charge, reps au poids du corps. */
function Valeur({ kg, reps }: { kg: number | null; reps: number }) {
  return kg === null ? (
    <p className="perf__val">
      {reps} <small>reps</small>
    </p>
  ) : (
    <p className="perf__val">
      {formatKg(kg).replace(' kg', '')} <small>kg</small>
    </p>
  );
}

function Perf({ stats, exercise, loading }: { stats: ExerciseStats | undefined; exercise: Exercise; loading: boolean }) {
  const vide = loading ? 'Chargement…' : 'Première fois';
  const last = stats?.last;
  const pr = stats?.pr;
  return (
    <section className="perf" aria-label="Repères">
      <div className="perf__bloc perf__bloc--derniere">
        <h2>
          Dernière fois {last && <span>{formatDay(last.date)}</span>}
        </h2>
        {last ? (
          <>
            <Valeur kg={last.best.weightKg} reps={last.best.reps} />
            <p className="perf__detail">{exercise.kind === 'bodyweight' ? last.sets.map((s) => s.reps).join(', ') : `${last.sets.map((s) => s.reps).join(', ')} reps`}</p>
          </>
        ) : (
          <p className="perf__vide">{vide}</p>
        )}
      </div>
      <div className="perf__bloc perf__bloc--pr">
        <h2>
          PR {pr && <span>{formatDay(pr.date)}</span>}
        </h2>
        {pr ? (
          <>
            <Valeur kg={pr.weightKg} reps={pr.reps} />
            {pr.weightKg !== null && <p className="perf__detail">{pr.reps} reps</p>}
            {exercise.kind === 'weighted' && stats?.e1rm && <p className="perf__detail">1RM estimé {formatKg(stats.e1rm.valueKg)}</p>}
          </>
        ) : (
          <p className="perf__vide">{vide}</p>
        )}
      </div>
    </section>
  );
}

function Historique({ stats, exercise }: { stats: ExerciseStats; exercise: Exercise }) {
  if (!stats.history.length) return null;
  return (
    <section className="historique" aria-labelledby="fiche-historique">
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
                  <Link to={`/historique/${h.workoutId}`}>{formatDay(h.date)}</Link>
                </td>
                <td className={isPr ? 'pr' : undefined}>
                  {formatSet(isPr && stats.pr ? stats.pr : best).replace(' kg', '')}
                  {isPr && <span className="visuellement-cache"> (PR)</span>}
                </td>
                <td className="droite">{h.sets.length}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}

/** Ajoute l'exercice à la séance en cours, ou en commence une avec lui. */
function AjouterALaSeance({ exercise }: { exercise: Exercise }) {
  const local = useLocalState();
  const navigate = useNavigate();
  const [failed, setFailed] = useState(false);
  const deja = local?.active?.exercises.some((e) => e.exerciseId === exercise.id);
  const ajouter = async () => {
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
        <Alerte bloc>Exercice non ajouté : le téléphone n’a pas pu l’enregistrer. Réessaie.</Alerte>
      )}
      <button className="btn btn--action" type="button" onClick={() => void ajouter()} disabled={!local}>
        {deja ? 'Voir dans la séance' : 'Ajouter à la séance'}
      </button>
    </>
  );
}
