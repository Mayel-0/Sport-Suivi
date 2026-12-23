import { useQuery } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { ApiError, apiGet, loadErrorText, NetworkError, type SplitSlug, type Suggestion } from '../api';
import { Scene } from '../pages/Scene';
import { Alerte } from '../ui/Alerte';
import { Bas } from '../ui/Bas';
import { Icon } from '../ui/Icon';
import { rememberSuggestion } from './actions';
import { formatSet } from './format';
import type { LocalState } from './store';

type Split = NonNullable<Suggestion['split']>;

interface SuggestedWorkoutProps {
  local: LocalState;
  /** Accepter : la séance démarre avec ces exercices. */
  onAccept: (exercises: Suggestion['exercises'], split: Split) => void;
  /** Séance libre, sans exercice au départ. */
  onFree: () => void;
  freeLabel: string;
  starting: boolean;
  /** Sous la scène (séance restée ouverte, erreur au démarrage). */
  children?: ReactNode;
  /** Sous le programme (dernière séance). */
  after?: ReactNode;
}

/** Proposition reçue du serveur ; sans réseau, la dernière reçue (groupe proposé seulement). */
function useSuggestion(group: SplitSlug | undefined, local: LocalState) {
  const query = useQuery({
    queryKey: ['workouts', 'suggestion', group ?? 'auto'],
    queryFn: async () => {
      const suggestion = await apiGet<Suggestion>(group ? `/workouts/suggestion?group=${group}` : '/workouts/suggestion');
      // Réponse inattendue (page d'un intermédiaire, ancienne API) : traitée comme une panne.
      if (!Array.isArray(suggestion?.exercises) || !Array.isArray(suggestion?.splits)) throw new ApiError(502);
      if (!group) await rememberSuggestion(suggestion);
      return suggestion;
    },
    gcTime: 0, // l'historique a pu changer : jamais une proposition d'avant
    // Hors ligne : la dernière proposition tout de suite, sans attendre trois essais.
    retry: (count, err) => !(err instanceof NetworkError) && count < 1,
  });
  const cached = !group && query.error instanceof NetworkError ? local.suggestion : undefined;
  return { suggestion: query.data ?? cached, offline: !query.data && !!cached, error: query.error, loading: query.isPending };
}

/**
 * Prochaine séance proposée, en scène sur l'accueil. Chaque choix tient en un geste : l'accepter,
 * changer de groupe, retirer un exercice, ou partir en séance libre.
 */
export function SuggestedWorkout({ local, onAccept, onFree, freeLabel, starting, children, after }: SuggestedWorkoutProps) {
  const [group, setGroup] = useState<SplitSlug>();
  const [removed, setRemoved] = useState<number[]>([]);
  const [changing, setChanging] = useState(false);
  const { suggestion, offline, error, loading } = useSuggestion(group, local);

  const free = (
    <button className="btn btn--action" type="button" onClick={onFree} disabled={starting}>
      {freeLabel}
    </button>
  );

  if (loading || !suggestion) {
    return (
      <>
        <Scene muscles={[]}>
          <h1 id="accueil-titre">{loading ? 'Accueil' : 'Proposition indisponible'}</h1>
          {loading && (
            <p className="scene__detail" role="status">
              Chargement de la proposition…
            </p>
          )}
        </Scene>
        {children}
        {!loading && (
          <div className="accueil__alerte">
            <Alerte
              bloc
              action={
                group ? (
                  <button type="button" onClick={() => setGroup(undefined)}>
                    Revenir
                  </button>
                ) : undefined
              }
            >
              {loadErrorText(error)}
            </Alerte>
          </div>
        )}
        {after}
        <Bas action={free} />
      </>
    );
  }

  const { split } = suggestion;
  const exercises = suggestion.exercises.filter((e) => !removed.includes(e.id));
  const choose = (slug: SplitSlug) => {
    setGroup(slug);
    setRemoved([]);
    setChanging(false);
  };
  const choices = suggestion.splits.filter((s) => s.slug !== split?.slug);
  // Premier lancement (maquette accueil.html, état « choisir ») : pas de proposition, quatre gros boutons.
  const first = !split;

  return (
    <>
      <Scene muscles={split?.muscles ?? []}>
        <h1 id="accueil-titre">{split ? split.name : 'Quel groupe\u00a0?'}</h1>
        <p className="scene__pourquoi">{first ? 'Première séance' : suggestion.reason}</p>
        {first && <p className="scene__detail">Choisis, l’app proposera la suite.</p>}
        {split && <p className="scene__detail">{plural(exercises.length, 'exercice')}</p>}
        {split && (
          <button className="scene__changer" type="button" aria-expanded={changing} onClick={() => setChanging(!changing)}>
            Changer
          </button>
        )}
      </Scene>
      {offline && (
        <p className="info" role="status">
          <Icon name="hors" />
          Hors ligne&nbsp;: dernière proposition reçue.
        </p>
      )}
      {children}

      {first && (
        <section className="groupes groupes--premiere" aria-labelledby="groupes-titre">
          <h2 id="groupes-titre">Groupe du jour</h2>
          {suggestion.splits.map((s) => (
            <button key={s.slug} className="btn" type="button" onClick={() => choose(s.slug)} disabled={offline}>
              {s.name}
            </button>
          ))}
        </section>
      )}

      {split && changing && (
        <div className="groupes">
          <div className="groupes__liste" role="group" aria-label="Autre groupe">
            {choices.map((s) => (
              <button key={s.slug} className="btn" type="button" onClick={() => choose(s.slug)} disabled={offline}>
                {s.name}
              </button>
            ))}
          </div>
          <button className="lien" type="button" onClick={onFree} disabled={starting}>
            Séance libre, sans proposition
          </button>
        </div>
      )}

      {split && (
        <section className="programme" aria-labelledby="programme-titre">
          <h2 id="programme-titre">Au programme</h2>
          {exercises.length > 0 ? (
            <ol>
              {exercises.map((e) => (
                <li key={e.id}>
                  <span>{e.name}</span>
                  {e.last ? <b>{formatSet(e.last)}</b> : <span className="nouveau">Première fois</span>}
                  <button className="btn-ico" type="button" onClick={() => setRemoved([...removed, e.id])} aria-label={`Retirer ${e.name}`}>
                    <Icon name="croix" />
                  </button>
                </li>
              ))}
            </ol>
          ) : (
            <p className="nouveau">Aucun exercice&nbsp;: tu les ajoutes pendant la séance.</p>
          )}
        </section>
      )}
      {after}
      <Bas
        action={
          split && (
            <button className="btn btn--action" type="button" onClick={() => onAccept(exercises, split)} disabled={starting}>
              Commencer
            </button>
          )
        }
      />
    </>
  );
}

const plural = (n: number, word: string) => `${n} ${word}${n > 1 ? 's' : ''}`;
