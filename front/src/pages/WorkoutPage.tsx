import { useQuery } from '@tanstack/react-query';
import { useMe } from '../auth';
import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router';
import { ApiError, apiGet, loadErrorText, type Workout } from '../api';
import { useExerciseStats } from '../catalog';
import { Bas } from '../ui/Bas';
import { Barres } from '../ui/Etape';
import { Etoiles, MarqueOr } from '../ui/Etoiles';
import { Icon } from '../ui/Icon';
import { Picto } from '../ui/Picto';
import { enChargement, Sq, StatutChargement, useModeSquelette, ZoneSquelette } from '../ui/Squelette';
import { Trame } from '../ui/Trame';
import { useGarde } from '../ui/useGarde';
import type { TrameOptions } from '../ui/dessinTrame';
import { abandonWorkout, addExercise, chooseScheme, createSaved, rememberBilanSaved, finishWorkout, savedFromWorkout, removeExercise, removeSet, rememberStats, resumeServerWorkout } from '../workout/actions';
import { AddExerciseSheet } from '../workout/AddExerciseSheet';
import { ChoixMachine } from '../workout/ChoixMachine';
import { FinishSheet } from '../workout/FinishSheet';
import { BaisseSheet } from '../workout/BaisseSheet';
import { peutBaisser } from '../workout/degressif';
import { formatDay, formatSerie, formatSet, totalReps } from '../workout/format';
import { latestRecord, objectifAtteint, prSetIds } from '../workout/records';
import { MachinesSheet } from '../workout/MachinesSheet';
import { REBOND_MS, SetForm } from '../workout/SetForm';
import { SetSheet } from '../workout/SetSheet';
import type { LocalExercise, LocalSet, LocalState, LocalWorkout } from '../workout/store';
import { SyncStatus } from '../workout/SyncStatus';
import { TypeSeries } from '../workout/TypeSeries';
import { useLocalState } from '../workout/useLocalState';
import { useNow } from '../workout/useNow';

const TRAME_SEANCE: TrameOptions = { portee: () => 26, rMax: 5.6, gris: false };
const UNDO_MS = 5000;
const MINUTE_MS = 60_000;
type Phase = 'machine' | 'serie' | 'repos';
/** Saisie ouverte sur cette machine : une entrée d'historique, que le retour du téléphone referme. */
type EtatHistorique = { serie?: string } | null;

/**
 * Séance en cours. Tout est lu et écrit sur le téléphone (IndexedDB) : l'écran marche sans réseau,
 * les envois partent quand il revient. Une machine à la fois, en trois écrans :
 * « machine » (la découvrir), « serie » (saisir), « repos » (souffler, puis série ou machine suivante).
 */

export function WorkoutPage() {
  const { id } = useParams();
  const local = useLocalState();

  if (!local) return <ChargementSeance />;
  if (local.active && local.active.id === id) return <ActiveWorkout workout={local.active} local={local} />;
  // Terminée ou supprimée sur ce téléphone, envoi peut-être encore en file : jamais reprise depuis le serveur.
  if (local.bilan?.workout.id === id) return <Navigate to={`/seance/${id}/bilan`} replace />;
  return <OtherWorkout id={id!} hasActive={local.active !== null} closing={closingHere(local, id!)} />;
}

/** Fin ou suppression de cette séance encore en file d'envoi : le serveur la croit ouverte. */
const closingHere = (state: LocalState, id: string) =>
  state.outbox.some((o) => o.path === `/workouts/${id}` && (o.method === 'DELETE' || (o.method === 'PATCH' && 'finishedAt' in ((o.body as object) ?? {}))));

/** Exercice ouvert par défaut : le dernier où une série a été faite, sinon le premier. */
const startIndex = (workout: LocalWorkout) => Math.max(0, workout.exercises.findLastIndex((e) => e.sets.length > 0));

/** Ids des séries pas encore arrivées au serveur (création ou correction en file). */
function pendingSetIds(state: LocalState): Set<string> {
  const ids = new Set<string>();
  for (const op of state.outbox) {
    if (op.method === 'POST' && op.path.endsWith('/sets')) ids.add((op.body as { id: string }).id);
    if (op.method === 'PATCH' && op.path.startsWith('/sets/')) ids.add(op.path.slice('/sets/'.length));
  }
  return ids;
}

function ActiveWorkout({ workout, local }: { workout: LocalWorkout; local: LocalState }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [index, setIndex] = useState(() => startIndex(workout));
  const [phase, setPhase] = useState<Exclude<Phase, 'serie'>>(() => (workout.exercises[startIndex(workout)]?.sets.length ? 'repos' : 'machine'));
  // Retour du téléphone ou glissement iPhone : l'écran change sans rejouer l'arrivée par la droite.
  const [animer, setAnimer] = useState(true);
  const retourAttendu = useRef(false); // le retour vient de l'app (Valider, « Revenir »), pas du téléphone
  useEffect(() => {
    const surRetour = () => {
      if (retourAttendu.current) retourAttendu.current = false;
      else setAnimer(false);
    };
    window.addEventListener('popstate', surRetour);
    return () => window.removeEventListener('popstate', surRetour);
  }, []);
  /** Heure de la dernière série validée ici : le repos se compte à partir d'elle. */
  const [reposDepuis, setReposDepuis] = useState<number | null>(null);
  const [sheet, setSheet] = useState<'add' | 'finish' | 'machines' | { setId: string; baisse?: boolean } | null>(null);
  // Suppression différée de 5 s : « Annuler » la rattrape ; quitter l'écran la confirme.
  const [deleting, setDeleting] = useState<{ weId: string; setId: string } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const deletingRef = useRef(deleting);
  useEffect(() => {
    deletingRef.current = deleting;
  });
  useEffect(
    () => () => {
      clearTimeout(timer.current);
      const pending = deletingRef.current;
      if (pending) void removeSet(pending.weId, pending.setId);
    },
    [],
  );

  const minutes = Math.floor((useNow(MINUTE_MS) - new Date(workout.startedAt).getTime()) / MINUTE_MS);
  const count = workout.exercises.length;
  const current = count ? workout.exercises[Math.min(index, count - 1)] : undefined;
  const position = current ? workout.exercises.indexOf(current) : 0;
  // Machine suivante, sinon une machine sautée plus haut (sans série) ; sinon fin de liste.
  const next = workout.exercises[position + 1] ?? workout.exercises.slice(0, position).find((e) => e.sets.length === 0);
  const pending = pendingSetIds(local);

  const commitDelete = (target: { weId: string; setId: string }) => {
    clearTimeout(timer.current);
    setDeleting(null);
    void removeSet(target.weId, target.setId);
  };
  const askDelete = (weId: string, setId: string) => {
    if (deleting) commitDelete(deleting);
    setSheet(null);
    setDeleting({ weId, setId });
    timer.current = setTimeout(() => commitDelete({ weId, setId }), UNDO_MS);
  };
  const add = async (exercise: Parameters<typeof addExercise>[0]) => {
    setSheet(null);
    await addExercise(exercise);
    ouvrir(count); // la nouvelle machine, ajoutée à la fin
  };
  const enSerie = current !== undefined && (location.state as EtatHistorique)?.serie === current.id;
  const enSerieRef = useRef(enSerie);
  useEffect(() => {
    enSerieRef.current = enSerie;
  });
  const ouvrirSerie = () => {
    setAnimer(true);
    navigate(location.pathname, { state: { serie: current?.id } satisfies EtatHistorique });
  };
  const quitterSerie = () => {
    // Relu au moment du retour : la série a pu s'écrire après un retour du téléphone, déjà sorti de la saisie.
    if (!enSerieRef.current) return;
    retourAttendu.current = true;
    setAnimer(true);
    navigate(-1);
  };
  const ouvrir = (i: number) => {
    setSheet(null);
    quitterSerie();
    setAnimer(true);
    setIndex(i);
    setPhase('machine');
  };
  // Dernière série supprimée pendant le repos : plus rien à montrer, on revient à la machine.
  const vues = current?.sets.filter((s) => s.id !== deleting?.setId).length ?? 0;
  const ecran: Phase = enSerie ? 'serie' : phase === 'repos' && vues > 0 ? 'repos' : 'machine';
  const retour = ecran === 'serie';
  // Changement d'écran : on repart du haut, et le lecteur d'écran repart du nom de la machine.
  const titre = useRef<HTMLHeadingElement>(null);
  const premierEcran = useRef(true);
  useEffect(() => {
    if (window.scrollY > 0) window.scrollTo(0, 0);
    if (premierEcran.current) premierEcran.current = false;
    else titre.current?.focus({ preventScroll: true });
  }, [ecran, position]);

  return (
    <div className="ecran-seance">
      <header className="entete zone-rouge">
        <div className="zone-rouge__aplat" />
        <Trame reglage={TRAME_SEANCE} />
        <div className="zone-rouge__haut" />
        <div className="entete__barre">
          {retour ? (
            <button className="btn-ico" type="button" onClick={quitterSerie} aria-label="Revenir">
              <Icon name="retour" />
            </button>
          ) : (
            <Link className="btn-ico" to="/" aria-label="Mettre la séance en pause">
              <Icon name="retour" />
            </Link>
          )}
          <p className="entete__seance">
            <span className="entete__titre">{workout.title ?? 'Séance libre'}</span> <span>{minutes} min</span>
          </p>
          <button className="entete__fin" type="button" onClick={() => setSheet('finish')}>
            Terminer
          </button>
        </div>
        {count > 1 && (
          <Barres total={count} courante={position} faites={workout.exercises.map((e) => e.sets.length > 0)} libelle={`Machine ${position + 1} sur ${count}`} />
        )}
        <div className="entete__exo">
          <h1 ref={titre} tabIndex={-1}>
            {current?.name ?? 'Première machine'}
          </h1>
          {count > 0 && (
            <button className="entete__machines" type="button" onClick={() => setSheet('machines')} aria-label={`Machine ${position + 1} sur ${count}, voir la liste`}>
              {position + 1} sur {count}
              <Icon name="liste" />
            </button>
          )}
        </div>
      </header>

      <SyncStatus quoi="série" enAttente={workout.exercises.flatMap((e) => e.sets).filter((s) => pending.has(s.id)).length} />

      {current ? (
        <ExerciseBlock
          key={current.id}
          exercise={{ ...current, sets: current.sets.filter((s) => s.id !== deleting?.setId) }}
          phase={ecran}
          animer={animer}
          pending={pending}
          reposDepuis={reposDepuis}
          suivante={next?.name}
          onSerie={ouvrirSerie}
          onSuivante={() => next && ouvrir(workout.exercises.indexOf(next))}
          onValidee={() => {
            setReposDepuis(Date.now());
            setPhase('repos');
            quitterSerie();
          }}
          onAjouter={() => setSheet('add')}
          onTerminer={() => setSheet('finish')}
          onEditSet={(setId) => setSheet({ setId })}
          onBaisser={(setId) => setSheet({ setId, baisse: true })}
        />
      ) : (
        // Séance perso vide (seance.html, « perso-vide ») : rien n'est proposé, le choix de la première machine est la page.
        <section className="choisir" aria-label="Choisir la première machine">
          <ChoixMachine excludeIds={[]} onAdd={(e) => void add(e)} />
        </section>
      )}

      {deleting && (
        <div className="toast" role="status">
          Série supprimée
          <button type="button" onClick={() => (clearTimeout(timer.current), setDeleting(null))}>
            Annuler
          </button>
        </div>
      )}
      {sheet === 'add' && <AddExerciseSheet excludeIds={workout.exercises.map((e) => e.exerciseId)} onAdd={(e) => void add(e)} onClose={() => setSheet(null)} />}
      {sheet === 'machines' && current && (
        <MachinesSheet
          machines={workout.exercises}
          courante={current.id}
          onOuvrir={ouvrir}
          onAjouter={() => setSheet('add')}
          onRetirer={async () => {
            await removeExercise(current.id);
            ouvrir(Math.max(0, position - 1));
          }}
          onClose={() => setSheet(null)}
        />
      )}
      {sheet === 'finish' && (
        <FinishSheet
          onClose={() => setSheet(null)}
          keepName={workout.savedWorkoutId ? undefined : (workout.title ?? `Séance du ${formatDay(workout.startedAt)}`)}
          onFinish={async (keepAs) => {
            if (deleting) commitDelete(deleting);
            const kept = keepAs
              ? savedFromWorkout({ ...workout, exercises: workout.exercises.map((e) => ({ ...e, sets: e.sets.filter((x) => x.id !== deleting?.setId) })) })
              : null;
            await finishWorkout();
            // Après la fin, dans la file : le serveur relie la séance terminée à la séance gardée.
            if (keepAs && kept) await rememberBilanSaved(await createSaved({ name: keepAs, exercises: kept, fromWorkoutId: workout.id }));
            navigate(`/seance/${workout.id}/bilan`, { replace: true });
          }}
          onAbandon={async () => {
            clearTimeout(timer.current);
            setDeleting(null);
            await abandonWorkout();
            navigate('/', { replace: true });
          }}
        />
      )}
      {typeof sheet === 'object' && sheet && current && (
        <EditSet exercise={current} setId={sheet.setId} baisse={sheet.baisse} onClose={() => setSheet(null)} onDelete={askDelete} />
      )}
    </div>
  );
}

interface EditSetProps {
  exercise: LocalExercise;
  setId: string;
  /** « Baisser » : ajoute un palier sans pause au lieu de corriger la série. */
  baisse?: boolean;
  onClose: () => void;
  onDelete: (weId: string, setId: string) => void;
}

function EditSet({ exercise, setId, baisse, onClose, onDelete }: EditSetProps) {
  const set = exercise.sets.find((s) => s.id === setId);
  if (!set) return null;
  const rank = exercise.sets.filter((s) => !s.isWarmup).findIndex((s) => s.id === setId) + 1;
  if (baisse) return <BaisseSheet exercise={exercise} set={set} rank={rank} onClose={onClose} />;
  return <SetSheet exercise={exercise} set={set} rank={rank} onClose={onClose} onDelete={() => onDelete(exercise.id, setId)} />;
}

interface ExerciseBlockProps {
  exercise: LocalExercise;
  phase: Phase;
  /** Faux après un retour du téléphone : le navigateur a déjà animé le changement. */
  animer: boolean;
  pending: Set<string>;
  reposDepuis: number | null;
  /** Nom de la machine d'après ; absent à la fin de la liste. */
  suivante?: string;
  onSerie: () => void;
  onSuivante: () => void;
  onValidee: () => void;
  onAjouter: () => void;
  onTerminer: () => void;
  onEditSet: (setId: string) => void;
  /** Drop set : ajouter une baisse sans pause à la dernière série. */
  onBaisser: (setId: string) => void;
}

function ExerciseBlock({ exercise, phase, animer, pending, reposDepuis, suivante, onSerie, onSuivante, onValidee, onAjouter, onTerminer, onEditSet, onBaisser }: ExerciseBlockProps) {
  const stats = useExerciseStats(exercise.exerciseId);
  const { data: me } = useMe();

  // Gardés avec la séance : la dernière fois et le PR restent là hors ligne et après fermeture.
  useEffect(() => {
    if (stats.data && !exercise.previous) void rememberStats(exercise.id, stats.data);
  }, [stats.data, exercise.id, exercise.previous]);

  const withPrevious = { ...exercise, previous: exercise.previous ?? stats.data };
  const prs = prSetIds(withPrevious);
  const record = latestRecord(withPrevious);
  // PR battu plus tôt dans la séance : la case PR du haut le montre (en doré) ; corrigé ou supprimé, elle revient.
  const recordDuJour = exercise.sets.filter((s) => prs.has(s.id)).at(-1);
  // Cible de « Refaire » atteinte : doré aussi, tant qu'aucun PR ne tombe sur la machine.
  const objectif = record || prs.size ? null : objectifAtteint(withPrevious);
  // Séries déjà là à l'ouverture (retour sur l'écran, reprise) : elles ne rejouent pas leur animation.
  const [initiales] = useState(() => new Set(exercise.sets.map((s) => s.id)));
  const neuve = (setId: string) => !initiales.has(setId);
  // Type de séries : celui de la séance, sinon le dernier choix sur la machine. Ouvert avant la 1re série.
  const scheme = exercise.setScheme !== undefined ? exercise.setScheme : (withPrevious.previous?.setScheme ?? null);
  const derniere = exercise.sets.at(-1);
  const baissable = derniere && !derniere.isWarmup && peutBaisser(derniere) ? derniere : undefined;
  const prochaine = `Série ${exercise.sets.filter((s) => !s.isWarmup).length + 1}`;
  let rank = 0;
  const classePhase = animer ? 'exercice phase' : 'exercice phase phase--fixe';

  if (phase === 'machine') {
    return (
      <section aria-label={exercise.name} className={classePhase} key="machine">
        <div className="presentation">
          <Picto id={exercise.picto} />
        </div>
        <Reperes exercise={withPrevious} loading={stats.isPending} record={recordDuJour} />
        <TypeSeries value={scheme} onChange={(t) => void chooseScheme(exercise.id, t)} />
        <BasPhase
          gauche={suivante ? <Suivante nom={suivante} verbe="Passer à" onClick={onSuivante} /> : undefined}
          principal={exercise.sets.length ? 'Continuer' : 'C’est parti'}
          onPrincipal={onSerie}
        />
      </section>
    );
  }
  if (phase === 'serie') {
    return (
      <section aria-label={exercise.name} className={classePhase} key="serie">
        <Reperes exercise={withPrevious} loading={stats.isPending} record={recordDuJour} />
        {/* key : le formulaire repart de la dernière fois dès qu'elle arrive. */}
        <SetForm
          key={`${withPrevious.previous ? 'known' : 'unknown'}-${scheme ?? 'aucun'}`}
          exercise={withPrevious}
          scheme={scheme}
          profil={me ?? null}
          onValidee={onValidee}
        />
      </section>
    );
  }

  return (
    <section aria-label={exercise.name} className={classePhase} key="repos">
      {record ? (
        // Doré (maquette v5, « pr ») : chiffres dorés sur fond sombre, quelques étoiles. Le doré est réservé à ce qui vient de tomber.
        <section
          key={record.set.id} // nouveau PR battu : le bloc rejoue son arrivée
          className={neuve(record.set.id) ? 'record or' : 'record or record--vu'}
          aria-labelledby={`${exercise.id}-record`}
        >
          <h2 id={`${exercise.id}-record`}>
            <Icon name="etoile" />
            Nouveau PR
          </h2>
          <p className="or__val">{formatSet(record.set, exercise.kind)}</p>
          <p className="record__ancien">
            Avant : {formatSet(record.before, exercise.kind)}
            {record.date ? `, le ${formatDay(record.date)}` : ', plus tôt dans la séance'}
          </p>
          {neuve(record.set.id) && <Etoiles />}
        </section>
      ) : objectif && exercise.target ? (
        <section className={neuve(objectif.id) ? 'record or' : 'record or record--vu'} aria-labelledby={`${exercise.id}-record`}>
          <h2 id={`${exercise.id}-record`}>
            <Icon name="etoile" />
            Objectif atteint
          </h2>
          <p className="or__val">{formatSet(objectif, exercise.kind)}</p>
          <p className="record__ancien">Visé&nbsp;: {formatSet(exercise.target, exercise.kind)}. C’est fait.</p>
          {neuve(objectif.id) && <Etoiles />}
        </section>
      ) : null}
      {reposDepuis !== null && <Repos depuis={reposDepuis} />}
      <p role="status" className="visuellement-cache">
        {record ? `Nouveau PR : ${formatSet(record.set, exercise.kind)}` : objectif ? `Objectif atteint : ${formatSet(objectif, exercise.kind)}` : ''}
      </p>

      {exercise.sets.length > 0 && (
        <section className="series" aria-label="Séries faites">
          <ol>
            {exercise.sets.map((set) => {
              const name = set.isWarmup ? 'l’échauffement' : `la série ${++rank}`;
              const isPr = prs.has(set.id);
              const isObjectif = objectif?.id === set.id;
              return (
                <li key={set.id} data-pr={isPr || undefined}>
                  <button
                    className={['serie', set.isWarmup && 'serie--echauffement', (isPr || isObjectif) && 'serie--or', neuve(set.id) && 'serie-neuve'].filter(Boolean).join(' ')}
                    type="button"
                    onClick={() => onEditSet(set.id)}
                    aria-label={`Corriger ${name}, ${formatSerie(set, exercise.kind)}${set.drops?.length ? `, ${totalReps(set)} répétitions en tout` : ''}`}
                  >
                    <span>{formatSerie(set, exercise.kind)}</span>{' '}
                    {isPr ? (
                      <MarqueOr neuve={neuve(set.id)}>PR</MarqueOr>
                    ) : isObjectif ? (
                      <MarqueOr neuve={neuve(set.id)}>Objectif</MarqueOr>
                    ) : pending.has(set.id) ? (
                      <span className="attente">
                        <Icon name="attente" />
                        sur le téléphone
                      </span>
                    ) : set.isWarmup ? (
                      <span className="tag">Échauffement</span>
                    ) : set.drops?.length ? (
                      <span className="tag">{totalReps(set)} reps</span>
                    ) : (
                      <Icon name="crayon" />
                    )}
                  </button>
                </li>
              );
            })}
          </ol>
          {baissable && (
            <button className="btn ajout-baisse" type="button" onClick={() => onBaisser(baissable.id)}>
              <Icon name="plus" />
              Baisser la charge, sans pause
            </button>
          )}
        </section>
      )}

      {!suivante && (
        <div className="apres">
          <button className="btn btn--neutre" type="button" onClick={onAjouter}>
            <Icon name="plus" />
            Ajouter une machine
          </button>
        </div>
      )}
      <BasPhase
        gauche={
          suivante ? (
            <Suivante nom={suivante} verbe="Machine suivante" onClick={onSuivante} />
          ) : (
            <button className="btn terminer" type="button" onClick={onTerminer} aria-label="Terminer la séance">
              Terminer
            </button>
          )
        }
        principal={prochaine}
        onPrincipal={onSerie}
      />
    </section>
  );
}

/** Machine d'après, à gauche du bouton principal : le nom, pas seulement « suivante ». */
function Suivante({ nom, verbe, onClick }: { nom: string; verbe: string; onClick: () => void }) {
  return (
    <button className="btn suivante" type="button" onClick={onClick}>
      <small>{verbe}</small> <span>{nom}</span>
    </button>
  );
}

/** Bas des écrans « machine » et « repos ». Un rebond du doigt sur « Valider » n'y touche rien. */
function BasPhase({ gauche, principal, onPrincipal }: { gauche?: React.ReactNode; principal: string; onPrincipal: () => void }) {
  const garde = useGarde(REBOND_MS);
  return (
    <div className={gauche ? 'bas-phase bas-phase--deux' : 'bas-phase'} onClickCapture={(e) => garde() && e.stopPropagation()}>
      <Bas
        nav={false}
        action={
          <>
            {gauche}
            <button className="btn btn--action" type="button" onClick={onPrincipal}>
              {principal}
            </button>
          </>
        }
      />
    </div>
  );
}

const SECONDE_MS = 1000;
/** Temps écoulé depuis la dernière série : un repère, sans durée imposée. */
function Repos({ depuis }: { depuis: number }) {
  const secondes = Math.max(0, Math.floor((useNow(SECONDE_MS) - depuis) / SECONDE_MS));
  const temps = `${Math.floor(secondes / 60)}:${String(secondes % 60).padStart(2, '0')}`;
  return (
    <div className="repos" role="timer" aria-label="Repos">
      <span>Repos</span>
      <b>{temps}</b>
    </div>
  );
}

/** Dernière fois et PR en deux blocs, comme la fiche. `record` : PR battu pendant la séance. */
function Reperes({ exercise, loading, record }: { exercise: LocalExercise; loading: boolean; record?: LocalSet }) {
  const { previous } = exercise;
  const mode = useModeSquelette(!previous && loading);
  // Pendant la lecture : une barre à la taille d'une série, annoncée une fois pour les deux blocs.
  if (previous && !previous.last && !previous.pr && !record) return <p className="premiere">Première fois sur cette machine</p>;
  const empty = !previous ? (loading ? <Sq>00 kg × 00</Sq> : 'Indisponible hors ligne') : 'Première fois';
  return (
    <ZoneSquelette value={mode}>
    <section className="reperes" aria-label="Repères" aria-busy={enChargement(mode) || undefined}>
      <StatutChargement mode={mode} libelle="Chargement de la dernière fois et du PR" />
      <div className="repere repere--derniere">
        <h2>Dernière fois</h2>
        <p className={previous?.last ? undefined : 'repere__vide'}>{previous?.last ? formatSet(previous.last.best, exercise.kind) : empty}</p>
      </div>
      {record ? (
        <div className="repere repere--pr or">
          <h2>
            PR<span className="visuellement-cache">, battu pendant la séance</span>
          </h2>
          <p>{formatSet(record, exercise.kind)}</p>
        </div>
      ) : (
        <div className="repere repere--pr">
          <h2>PR</h2>
          <p className={previous?.pr ? undefined : 'repere__vide'}>{previous?.pr ? formatSet(previous.pr, exercise.kind) : empty}</p>
        </div>
      )}
    </section>
    </ZoneSquelette>
  );
}

/** Lecture de la séance (téléphone ou serveur) : en-tête en place, une barre après 150 ms, annonce pour les lecteurs d'écran. */
function ChargementSeance() {
  const mode = useModeSquelette(true);
  return (
    <ZoneSquelette value={mode}>
      <SimpleScreen title="Séance" text={<Sq>Lecture de la séance en cours</Sq>}>
        <StatutChargement mode={mode} libelle="Chargement de la séance" />
      </SimpleScreen>
    </ZoneSquelette>
  );
}

function SimpleScreen({ title, text, status = false, children }: { title: string; text: React.ReactNode; status?: boolean; children?: React.ReactNode }) {
  return (
    <div className="ecran-seance">
      <header className="entete entete--court zone-rouge">
        <div className="zone-rouge__aplat" />
        <Trame reglage={TRAME_SEANCE} />
        <div className="zone-rouge__haut" />
        <div className="entete__exo">
          <h1>{title}</h1>
        </div>
      </header>
      <p className="etat" role={status ? 'status' : undefined}>
        {text}
      </p>
      {children}
    </div>
  );
}

/** Lien vers une séance qui n'est pas celle en cours sur ce téléphone. */
function OtherWorkout({ id, hasActive, closing }: { id: string; hasActive: boolean; closing: boolean }) {
  const query = useQuery({
    queryKey: ['workout', id],
    queryFn: () => apiGet<Workout>(`/workouts/${id}`),
    retry: (count, err) => !(err instanceof ApiError && err.status === 404) && count < 1,
  });

  const canResume = !hasActive && !closing && query.data && !query.data.finishedAt;
  // Sans effet si une séance est déjà en cours sur le téléphone : rejouer est sans danger.
  useEffect(() => {
    if (canResume) void resumeServerWorkout(query.data);
  }, [canResume, query.data]);

  const back = (
    <Bas
      nav={false}
      action={
        <Link className="btn btn--action" to="/">
          Retour à l’accueil
        </Link>
      }
    />
  );
  if (query.isPending || canResume) return <ChargementSeance />;
  if (query.error) {
    const notFound = query.error instanceof ApiError && query.error.status === 404;
    return (
      <SimpleScreen title={notFound ? 'Séance introuvable' : 'Séance'} text={notFound ? 'Cette séance n’existe pas.' : loadErrorText(query.error)}>
        {back}
      </SimpleScreen>
    );
  }
  return (
    <SimpleScreen title="Séance" text={query.data.finishedAt || closing ? 'Cette séance est terminée.' : 'Une autre séance est déjà en cours sur ce téléphone.'}>
      {back}
    </SimpleScreen>
  );
}
