import { useQuery } from '@tanstack/react-query';
import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { apiGet } from '../api';
import { offlineView } from '../offline/pack';
import { Alerte } from '../ui/Alerte';
import { Bas } from '../ui/Bas';
import { Icon, type IconName } from '../ui/Icon';
import { finishWorkout, startWorkout } from '../workout/actions';
import { formatDay, formatSet } from '../workout/format';
import type { LocalWorkout } from '../workout/store';
import { useLancer } from '../workout/useLancer';
import { useLocalState } from '../workout/useLocalState';
import { useNow } from '../workout/useNow';
import { useSuggestion } from '../workout/useSuggestion';
import { Scene } from './Scene';

const MINUTE_MS = 60_000;
/**
 * Attente de la séance restée ouverte sur le serveur, quand le téléphone a déjà ses données :
 * au-delà (réseau faible), les choix s'affichent ; le bloc « pas terminée » arrive s'il y a lieu.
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
    retry: false, // l'accueil l'attend : pas d'essais en série ; sans réponse, pas de bloc
    gcTime: 0, // jamais une réponse d'avant : la séance a pu être close depuis
    select: (page) => page.items[0] ?? null,
  });
}

const startTime = (iso: string) =>
  `${formatDay(iso)} à ${new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`;

/** Accueil : une question, trois façons de s'entraîner. Une séance en cours passe avant. */
export function HomePage() {
  const local = useLocalState();
  if (local?.active) return <PausedHome workout={local.active} />;
  return <ChoixDuJour local={local} />;
}

/** Séance en pause sur le téléphone : elle passe avant le choix du jour. */
function PausedHome({ workout }: { workout: LocalWorkout }) {
  const minutes = Math.floor((useNow(MINUTE_MS) - new Date(workout.startedAt).getTime()) / MINUTE_MS);
  const done = workout.exercises.filter((e) => e.sets.length > 0).length;
  const left = workout.exercises.filter((e) => e.sets.length === 0);
  return (
    <div className="ecran-accueil">
      <Scene muscles={workout.muscles ?? []}>
        <h1 id="accueil-titre">{workout.title ?? 'Séance libre'}</h1>
        <p className="scene__pourquoi">
          En pause, {done} {done > 1 ? 'machines' : 'machine'} sur {workout.exercises.length}
        </p>
        <p className="scene__detail">Commencée il y a {minutes} min</p>
      </Scene>
      {left.length > 0 && (
        <section className="programme" aria-labelledby="programme-titre">
          <h2 id="programme-titre">Reste à faire</h2>
          <ol>
            {left.map((e) => (
              <li key={e.id}>
                <span>{e.name}</span> {e.previous?.last && <b>{formatSet(e.previous.last.best, e.kind)}</b>}
              </li>
            ))}
          </ol>
        </section>
      )}
      <div className="pause">
        <button className="btn" type="button" onClick={() => void finishWorkout()}>
          Terminer sans reprendre
        </button>
      </div>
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

function ChoixDuJour({ local }: { local: ReturnType<typeof useLocalState> }) {
  // Envois en attente : le serveur n'est pas à jour (une fin de séance peut encore attendre).
  const active = useServerActiveWorkout(local?.outbox.length === 0);
  const serverActive = active.data;
  const debut = useDebut(ATTENTE_SERVEUR_MS);
  // Rien à toucher tant que la séance ouverte peut encore pousser les choix vers le bas.
  const attendre = !local || (active.isLoading && (debut || !offlineView()));
  const { suggestion } = useSuggestion(undefined, local);
  const { lancer, enCours, echec } = useLancer({ replace: false });
  const split = suggestion?.split;
  const gardees = local?.saved?.length ?? 0;

  return (
    <div className="ecran-accueil">
      <Scene muscles={split?.muscles ?? []}>
        <h1 id="accueil-titre">On fait quoi&nbsp;?</h1>
      </Scene>
      <div className="choix-jour" inert={attendre} data-attente={attendre || undefined}>
        {echec && <Alerte bloc>Séance non démarrée&nbsp;: le téléphone n’a pas pu l’enregistrer. Réessaie.</Alerte>}
        {serverActive && (
          <Choix icone="actualiser" titre="Reprendre ma séance" detail={`Commencée le ${startTime(serverActive.startedAt)}, pas terminée`} to={`/seance/${serverActive.id}`} fort />
        )}
        <Choix
          icone="haltere"
          titre="Séance proposée"
          detail={split ? `Conseillé\u00a0: ${split.name}` : 'L’app te fait la liste'}
          to="/depart/groupe"
          fort={!serverActive}
        />
        {/* Une nouvelle séance clôt côté serveur celle restée ouverte, à sa dernière série : rien n'est perdu. */}
        <Choix icone="crayon" titre="Noter ma séance" detail="Machine par machine" onClick={() => void lancer(() => startWorkout(PERSO))} disabled={enCours} />
        <Choix icone="liste" titre="Mes séances" detail={gardees ? `${gardees} gardée${gardees > 1 ? 's' : ''}, à refaire` : 'Prépare ou refais une séance'} to="/mes-seances" />
      </div>
      <Bas />
    </div>
  );
}

/** Séance perso : nommée, sans muscle à colorer, aucune machine insérée. */
const PERSO = { name: 'Séance perso', muscles: [] };

interface ChoixProps {
  icone: IconName;
  titre: string;
  detail: string;
  /** Le choix mis en avant : en rouge. */
  fort?: boolean;
  to?: string;
  onClick?: () => void;
  disabled?: boolean;
}

/** Gros bouton de l'accueil : un geste, une façon de faire. */
function Choix({ icone, titre, detail, fort, to, onClick, disabled }: ChoixProps) {
  const contenu: ReactNode = (
    <>
      <Icon name={icone} />
      <span>
        <b>{titre}</b> <small>{detail}</small>
      </span>
      <Icon name="suite" />
    </>
  );
  const classe = fort ? 'choix-carte choix-carte--fort' : 'choix-carte';
  return to ? (
    <Link className={classe} to={to}>
      {contenu}
    </Link>
  ) : (
    <button className={classe} type="button" onClick={onClick} disabled={disabled}>
      {contenu}
    </button>
  );
}
