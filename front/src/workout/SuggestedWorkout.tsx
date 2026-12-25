import { useQuery } from '@tanstack/react-query';
import { offlineView, packUpdatedAt, suggestionWithLocal } from '../offline/pack';
import { useState, type ReactNode } from 'react';
import { ApiError, apiGet, loadErrorText, NetworkError, type SplitSlug, type Suggestion } from '../api';
import { machinesSelon } from '../account/profil';
import { useMe } from '../auth';
import { Scene } from '../pages/Scene';
import { DepartPanneau } from './Depart';
import { Alerte } from '../ui/Alerte';
import { Bas } from '../ui/Bas';
import { Icon } from '../ui/Icon';
import { Picto } from '../ui/Picto';
import { Sq, StatutChargement, useModeSquelette, ZoneSquelette } from '../ui/Squelette';
import { Segments } from '../ui/Segments';
import { rememberMachineCount, rememberSuggestion } from './actions';
import { formatSet } from './format';
import type { LocalState } from './store';

type Split = NonNullable<Suggestion['split']>;

/** « Combien de machines ? » : 6 = « 6+ », la suite s'ajoute en séance. Défaut de la maquette : 5. */
export const MACHINE_COUNTS = [3, 4, 5, 6] as const;
export const MACHINE_COUNT_DEFAULT = 5;
const COUNT_OPTIONS = MACHINE_COUNTS.map((n) => (n === 6 ? { value: n, label: '6+', ariaLabel: '6 ou plus' } : { value: n, label: String(n) }));

/** Gabarit du chargement (accueil.html, état « chargement ») : textes d'exemple de longueur plausible. */
const SUGGESTION_FACTICE: Suggestion = {
  status: 'suggested',
  split: { slug: 'pull', name: 'Dos / biceps', muscles: [] },
  reason: 'Pas travaillé depuis 6 jours',
  allRecent: false,
  restHours: 48,
  exercises: [
    ['Tirage vertical', 55, 10],
    ['Rowing machine', 50, 10],
    ['Tirage horizontal', 45, 12],
    ['Curl pupitre', 20, 10],
    ['Curl marteau', null, 0],
  ].map(([name, weightKg, reps], i) => ({
    id: -1 - i,
    name: String(name),
    kind: 'weighted' as const,
    alreadyDone: weightKg !== null,
    why: weightKg !== null ? 'Faite 4 fois' : 'Épaule arrière',
    last: weightKg === null ? null : { weightKg: Number(weightKg), reps: Number(reps) },
  })),
  splits: [],
};

interface SuggestedWorkoutProps {
  /** Absent : état du téléphone pas encore lu, la proposition se charge quand même. */
  local: LocalState | null | undefined;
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
  /** Ce qui arrive sous la scène (children) se charge encore : gabarit jusque-là, rien ne pousse le programme après coup. */
  attendre?: boolean;
  /** Onglets de départ, dans l'aplat rouge. */
  onglets: ReactNode;
}

/** Proposition reçue du serveur ; sans réseau, la dernière reçue (groupe proposé seulement). */
function useSuggestion(group: SplitSlug | undefined, local: LocalState | null | undefined) {
  const query = useQuery({
    queryKey: ['workouts', 'suggestion', group ?? 'auto'],
    queryFn: async () => {
      const suggestion = await apiGet<Suggestion>(group ? `/workouts/suggestion?group=${group}` : '/workouts/suggestion');
      // Réponse inattendue (page d'un intermédiaire, ancienne API) : traitée comme une panne.
      if (!Array.isArray(suggestion?.exercises) || !Array.isArray(suggestion?.splits)) throw new ApiError(502);
      if (!group) await rememberSuggestion(suggestion);
      // Séance faite sans réseau, pas encore envoyée : la proposition en tient compte.
      return group ? suggestion : suggestionWithLocal(suggestion);
    },
    gcTime: 0, // l'historique a pu changer : jamais une proposition d'avant en mémoire
    // Celle du paquet hors ligne (pour ce groupe) tout de suite ; le réseau la remplace dès qu'il répond.
    initialData: () => offlineView()?.suggestions[group ?? 'auto'],
    initialDataUpdatedAt: packUpdatedAt,
    // Hors ligne : la dernière proposition tout de suite, sans attendre trois essais.
    retry: (count, err) => !(err instanceof NetworkError) && count < 1,
  });
  const cached = !group && query.error instanceof NetworkError ? local?.suggestion : undefined;
  return { suggestion: query.data ?? cached, offline: !query.data && !!cached, error: query.error, loading: query.isPending || !local };
}

/**
 * Prochaine séance proposée, en scène sur l'accueil. Chaque choix tient en un geste : l'accepter,
 * changer de groupe, retirer un exercice, ou partir en séance libre.
 */
export function SuggestedWorkout({ local, onAccept, onFree, freeLabel, starting, children, after, attendre = false, onglets }: SuggestedWorkoutProps) {
  const [group, setGroup] = useState<SplitSlug>();
  const [removed, setRemoved] = useState<number[]>([]);
  const [changing, setChanging] = useState(false);
  const { data: me } = useMe();
  const { suggestion: recue, offline, error, loading: enCours } = useSuggestion(group, local);
  const loading = enCours || attendre;
  const mode = useModeSquelette(loading);

  const free = (
    <button className="btn btn--action" type="button" onClick={onFree} disabled={starting}>
      {freeLabel}
    </button>
  );

  if (!loading && !recue) {
    return (
      <>
        <Scene muscles={[]} onglets={onglets}>
          <h1 id="accueil-titre">Proposition indisponible</h1>
        </Scene>
        <DepartPanneau mode="proposee">
        {children}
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
        {after}
        </DepartPanneau>
        <Bas action={free} />
      </>
    );
  }

  // Pendant le chargement : le vrai gabarit, rempli de la proposition factice, texte en barres et inerte.
  const factice = loading || !recue;
  // Gabarit : la dernière proposition reçue (même nombre d'exercices, le plus souvent), sinon celle de la maquette.
  const gabarit = local?.suggestion?.split ? local.suggestion : SUGGESTION_FACTICE;
  const suggestion = recue && !loading ? recue : gabarit;
  const { split } = suggestion;
  // Choix déjà fait sur ce téléphone, sinon l'intensité du profil (3, 4, 5), sinon 5.
  const count = local?.machineCount ?? machinesSelon(me?.intensity) ?? MACHINE_COUNT_DEFAULT;
  // Le serveur en propose jusqu'à 6, dans l'ordre : la liste suit le choix sans rechargement.
  const exercises = suggestion.exercises.filter((e) => !removed.includes(e.id)).slice(0, count);
  const choose = (slug: SplitSlug) => {
    setGroup(slug);
    setRemoved([]);
    setChanging(false);
  };
  const choices = suggestion.splits.filter((s) => s.slug !== split?.slug);
  // Premier lancement (maquette accueil.html, état « choisir ») : pas de proposition, quatre gros boutons.
  const first = !split;

  return (
    <ZoneSquelette value={mode}>
      <Scene muscles={factice ? [] : (split?.muscles ?? [])} inert={factice} onglets={onglets}>
        <h1 id="accueil-titre">
          <Sq rouge>{split ? split.name : 'Quel groupe\u00a0?'}</Sq>
        </h1>
        <p className="scene__pourquoi">
          <Sq>{first ? 'Première séance' : suggestion.reason}</Sq>
        </p>
        {first && <p className="scene__detail">Choisis, l’app proposera la suite.</p>}
        {split && (
          <p className="scene__detail">
            <Sq>{plural(exercises.length, 'machine')}</Sq>
          </p>
        )}
        {split && (
          <button className="scene__changer" type="button" aria-expanded={changing} onClick={() => setChanging(!changing)}>
            <Sq>Changer</Sq>
          </button>
        )}
      </Scene>
      <DepartPanneau mode="proposee">
      <StatutChargement mode={mode} libelle="Chargement de la séance proposée" />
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
        </div>
      )}

      {split && local && (
        <section className="nombre" aria-labelledby="nombre-titre" inert={factice}>
          <h2 id="nombre-titre">Combien de machines&nbsp;?</h2>
          <Segments chiffres options={COUNT_OPTIONS} value={count} onChange={(n) => void rememberMachineCount(n)} labelledBy="nombre-titre" />
        </section>
      )}

      {/* Téléphone pas encore lu (quelques ms) : rien sous la scène, le programme se pose avec le bon gabarit. */}
      {split && local && (
        <section className="programme" aria-labelledby="programme-titre" inert={factice}>
          <h2 id="programme-titre">Au programme</h2>
          {exercises.length > 0 ? (
            // Nouvelle liste à l'arrivée : les lignes sont remplacées (fondu), pas déplacées.
            <ol key={factice ? 'gabarit' : 'liste'}>
              {exercises.map((e) => (
                <li key={e.id}>
                  <Picto id={factice ? null : e.picto} />
                  <span>
                    <Sq>{e.name}</Sq>
                    {e.why && ' '}
                    {e.why && (
                      <small>
                        <Sq>{e.why}</Sq>
                      </small>
                    )}
                  </span>{' '}
                  {e.last ? (
                    <b>
                      <Sq>{formatSet(e.last, e.kind)}</Sq>
                    </b>
                  ) : (
                    <span className="nouveau">
                      <Sq>Première fois</Sq>
                    </span>
                  )}
                  <button className={factice ? 'btn-ico sq-cache' : 'btn-ico'} type="button" onClick={() => setRemoved([...removed, e.id])} aria-label={`Retirer ${e.name}`}>
                    <Icon name="croix" />
                  </button>
                </li>
              ))}
            </ol>
          ) : (
            <p className="nouveau">Aucun exercice&nbsp;: tu les ajoutes pendant la séance.</p>
          )}
          {count === 6 && exercises.length > 0 && <p className="programme__note">Au-delà de 6, ajoute tes machines pendant la séance.</p>}
        </section>
      )}
      {/* Sans proposition gardée, le gabarit n'a pas le bon nombre de lignes : la dernière séance attend la vraie. */}
      {local && (!factice || gabarit !== SUGGESTION_FACTICE) && after}
      </DepartPanneau>
      <Bas
        action={
          split && (
            <button
              className="btn btn--action"
              type="button"
              onClick={() => !factice && onAccept(exercises, split)}
              disabled={starting}
              aria-disabled={factice || undefined}
            >
              Commencer
            </button>
          )
        }
      />
    </ZoneSquelette>
  );
}

const plural = (n: number, word: string) => `${n} ${word}${n > 1 ? 's' : ''}`;
