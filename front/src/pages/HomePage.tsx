import { useQuery } from '@tanstack/react-query';
import { historyWithLocal, offlineView, packUpdatedAt } from '../offline/pack';
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { apiGet, type Suggestion, type WorkoutPage } from '../api';
import { Alerte } from '../ui/Alerte';
import { Bas } from '../ui/Bas';
import { Sq, useModeSquelette, ZoneSquelette } from '../ui/Squelette';
import { finishWorkout, rememberDepartMode, startSavedWorkout, startSuggestedWorkout, startWorkout } from '../workout/actions';
import { MesSeances } from '../workout/MesSeances';
import type { RefaireChoix } from '../workout/refaire';
import type { SavedWorkout } from '../api';
import { DepartOnglets, PersoDepart, type DepartMode } from '../workout/Depart';
import { formatDay, formatSet } from '../workout/format';
import type { LocalWorkout } from '../workout/store';
import { SuggestedWorkout } from '../workout/SuggestedWorkout';
import { Scene } from './Scene';
import { useLocalState } from '../workout/useLocalState';
import { useNow } from '../workout/useNow';

const MINUTE_MS = 60_000;
/**
 * Attente de la séance restée ouverte sur le serveur, quand le téléphone a déjà une proposition :
 * au-delà (réseau faible), le programme s'affiche ; le bloc « pas terminée » arrive s'il y a lieu.
 */
const ATTENTE_SERVEUR_MS = 800;

/** Vrai pendant `ms` après le premier rendu. */
function useDebut(ms: number): boolean {
  const [debut, setDebut] = useState(true);
  useEffect(() => {
    const t = setTimeout(() => setDebut(false), ms);
    return () => clearTimeout(t);
  }, [ms]);
  return debut;
}
interface WorkoutSummary {
  id: string;
  startedAt: string;
}

/** Séance restée ouverte sur le serveur (autre appareil, déconnexion en pleine séance). */
function useServerActiveWorkout(enabled: boolean) {
  return useQuery({
    queryKey: ['workouts', 'active'],
    queryFn: () => apiGet<{ items: WorkoutSummary[] }>('/workouts?active=true&limit=1'),
    enabled,
    retry: false, // l'accueil l'attend (gabarit) : pas d'essais en série ; sans réponse, pas de bloc
    gcTime: 0, // jamais une réponse d'avant : la séance a pu être close depuis
    select: (page) => page.items[0] ?? null,
  });
}

/** Gabarit du chargement de la dernière séance (accueil.html). */
const DERNIERE_FACTICE: WorkoutPage['items'][number] = {
  id: '',
  startedAt: '2026-12-19T18:00:00',
  finishedAt: '2026-12-19T18:52:00',
  note: null,
  exerciseCount: 5,
  split: { slug: 'push', name: 'Pecs / triceps' },
  hasPr: false,
};

const startTime = (iso: string) =>
  `${formatDay(iso)} à ${new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`;
const plural = (n: number, word: string) => `${n} ${word}${n > 1 ? 's' : ''}`;

export function HomePage() {
  const local = useLocalState();
  // Téléphone pas encore lu : même composant que la proposition (son squelette), pas de remontage ensuite.
  if (local?.active) return <PausedHome workout={local.active} />;
  return <SuggestionHome local={local} />;
}

/** Séance en pause sur le téléphone : elle passe avant la proposition. */
function PausedHome({ workout }: { workout: LocalWorkout }) {
  const minutes = Math.floor((useNow(MINUTE_MS) - new Date(workout.startedAt).getTime()) / MINUTE_MS);
  const done = workout.exercises.filter((e) => e.sets.length > 0).length;
  const left = workout.exercises.filter((e) => e.sets.length === 0);
  return (
    <div className="ecran-accueil">
      <Scene muscles={workout.muscles ?? []}>
        <h1 id="accueil-titre">{workout.title ?? 'Séance libre'}</h1>
        <p className="scene__pourquoi">
          En pause, {done} {done > 1 ? 'exercices' : 'exercice'} sur {workout.exercises.length}
        </p>
        <p className="scene__detail">Commencée il y a {minutes} min</p>
      </Scene>
      <div className="pause">
        <button className="btn" type="button" onClick={() => void finishWorkout()}>
          Terminer sans reprendre
        </button>
      </div>
      {left.length > 0 && (
        <section className="programme" aria-labelledby="programme-titre">
          <h2 id="programme-titre">Reste à faire</h2>
          <ol>
            {left.map((e) => (
              <li key={e.id}>
                <span>{e.name}</span>{' '}
                {e.previous?.last ? <b>{formatSet(e.previous.last.best, e.kind)}</b> : <span className="nouveau">Première fois</span>}
              </li>
            ))}
          </ol>
        </section>
      )}
      <LastWorkout />
      <Bas
        action={
          <Link className="btn btn--action" to={`/seance/${workout.id}`}>
            Reprendre la séance
          </Link>
        }
      />
    </div>
  );
}

function SuggestionHome({ local }: { local: ReturnType<typeof useLocalState> }) {
  const navigate = useNavigate();
  // Envois en attente : le serveur n'est pas à jour (une fin de séance peut encore attendre).
  const active = useServerActiveWorkout(local?.outbox.length === 0);
  const serverActive = active.data;
  const debut = useDebut(ATTENTE_SERVEUR_MS);
  const attendreServeur = active.isLoading && (debut || !offlineView());

  // Une nouvelle séance clôt côté serveur celle restée ouverte, à sa dernière série : rien n'est perdu.
  const [starting, setStarting] = useState(false);
  const startingNow = useRef(false); // un double appui arrive avant le nouveau rendu
  const [startFailed, setStartFailed] = useState(false);
  const start = (exercises?: Suggestion['exercises'], split?: { name: string; muscles: readonly string[] }) =>
    launch(() => (exercises ? startSuggestedWorkout(exercises, split) : startWorkout(split)));
  const launch = async (begin: () => Promise<{ id: string }>) => {
    if (startingNow.current) return; // double appui : une seule séance
    startingNow.current = true;
    setStarting(true);
    setStartFailed(false);
    try {
      const workout = await begin();
      navigate(`/seance/${workout.id}`);
    } catch {
      setStartFailed(true); // écriture sur le téléphone refusée : rien n'a démarré
    } finally {
      startingNow.current = false;
      setStarting(false);
    }
  };

  const mode: DepartMode = local?.departMode ?? 'proposee';
  const onglets = <DepartOnglets value={mode} onChange={(m) => void rememberDepartMode(m)} />;
  const avant = (
    <>
      {serverActive && (
        <div className="pause">
          <p>Séance du {startTime(serverActive.startedAt)} pas terminée.</p>
          <Link className="btn" to={`/seance/${serverActive.id}`}>
            Reprendre cette séance
          </Link>
        </div>
      )}
      {startFailed && (
        <div className="accueil__alerte">
          <Alerte bloc>Séance non démarrée&nbsp;: le téléphone n’a pas pu l’enregistrer. Réessaie.</Alerte>
        </div>
      )}
    </>
  );

  return (
    <div className="ecran-accueil">
      {mode === 'mes' && local ? (
        <MesSeances
          local={local}
          onglets={onglets}
          mode={mode}
          starting={starting}
          onStart={(saved: SavedWorkout, choix: RefaireChoix) => void launch(() => startSavedWorkout(saved, choix))}
        >
          {avant}
        </MesSeances>
      ) : mode === 'perso' ? (
        <PersoDepart onglets={onglets} mode={mode} starting={starting} onStart={() => void start([], PERSO)} after={<LastWorkout />}>
          {avant}
        </PersoDepart>
      ) : (
        <SuggestedWorkout
          local={local}
          starting={starting}
          freeLabel={serverActive ? 'Commencer une nouvelle séance' : 'Commencer une séance'}
          onAccept={(exercises, split) => void start(exercises, split)}
          onFree={() => void start()}
          after={<LastWorkout />}
          attendre={attendreServeur} // hors ligne la requête est en pause : isLoading reste faux
          onglets={onglets}
        >
          {avant}
        </SuggestedWorkout>
      )}
    </div>
  );
}

/** Séance perso : nommée, sans muscle à colorer, aucune machine insérée. */
const PERSO = { name: 'Séance perso', muscles: [] };

/** Dernière séance terminée : celle du serveur, sinon celle gardée sur le téléphone (jamais un chiffre inventé). */
function LastWorkout() {
  const { data: recue, isPending, failureCount } = useQuery({
    queryKey: ['workouts', 'last'],
    queryFn: async () => historyWithLocal(await apiGet<WorkoutPage>('/workouts?limit=5')),
    // Séances récentes du paquet (et celles faites sans réseau) : affichées tout de suite.
    initialData: () => offlineView()?.recent,
    initialDataUpdatedAt: packUpdatedAt,
    select: (page) => page.items.find((w) => w.finishedAt) ?? null,
  });
  // Premier essai raté (hors ligne) : plus de squelette, le bloc disparaît sans attendre les essais suivants.
  const attente = isPending && failureCount === 0;
  const mode = useModeSquelette(attente);
  const data = attente ? DERNIERE_FACTICE : recue;
  if (!data?.finishedAt) return null;
  const minutes = Math.round((new Date(data.finishedAt).getTime() - new Date(data.startedAt).getTime()) / MINUTE_MS);
  const day = new Date(data.startedAt).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' });
  return (
    <ZoneSquelette value={mode}>
      <section className="derniere" aria-labelledby="derniere-titre">
        <h2 id="derniere-titre">Dernière séance</h2>
        <p>
          <strong>
            <Sq>{data.split?.name ?? 'Séance libre'}</Sq>
          </strong>{' '}
          <span>
            <Sq>{day}</Sq>
          </span>
        </p>
        <p>
          <span>
            <Sq>
              {plural(data.exerciseCount, 'exercice')}, {minutes} min
            </Sq>
          </span>
          {data.hasPr && (
            <span className="pr">
              <Sq>PR battu</Sq>
            </span>
          )}
        </p>
      </section>
    </ZoneSquelette>
  );
}
