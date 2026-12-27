import { useState } from 'react';
import { Navigate, useLocation, useNavigate, useParams, useSearchParams } from 'react-router';
import { machinesSelon } from '../account/profil';
import { loadErrorText, type SplitSlug } from '../api';
import { useMe } from '../auth';
import { Alerte } from '../ui/Alerte';
import { Corps2D } from '../ui/Corps2D';
import { Etape } from '../ui/Etape';
import { Icon } from '../ui/Icon';
import { Picto } from '../ui/Picto';
import { Sq, useModeSquelette } from '../ui/Squelette';
import { useRetour } from '../ui/useRetour';
import { rememberMachineCount, startSuggestedWorkout } from '../workout/actions';
import { formatSet } from '../workout/format';
import { useDejaEnCours, useLancer } from '../workout/useLancer';
import { useLocalState } from '../workout/useLocalState';
import { MUSCLES_DU_GROUPE, useSuggestion } from '../workout/useSuggestion';

/** Séance proposée, une question par écran : le groupe, le nombre de machines, puis la liste. */
const TOTAL = 3;
export const MACHINE_COUNTS = [3, 4, 5, 6] as const;
export const MACHINE_COUNT_DEFAULT = 5;
const GROUPES = Object.keys(MUSCLES_DU_GROUPE) as SplitSlug[];
const NOMS: Record<SplitSlug, string> = { push: 'Pecs / triceps', pull: 'Dos / biceps', legs: 'Jambes', shoulders_abs: 'Épaules / abdos' };
const HEURE_MS = 3_600_000;
/** Posé sur les écrans 2 et 3 : heure du choix du groupe. Une séance démarrée depuis les a « consommés ». */
type EtatDepart = { depuis?: number } | null;

/** « Il y a 6 jours » sous chaque groupe ; rien si jamais travaillé. */
export function depuis(iso: string | null, now = Date.now()): string {
  if (!iso) return 'Pas encore fait';
  const heures = Math.max(0, Math.floor((now - Date.parse(iso)) / HEURE_MS));
  if (heures < 24) return heures < 1 ? 'À l’instant' : `Il y a ${heures} h`;
  const jours = Math.floor(heures / 24);
  return `Il y a ${jours} jour${jours > 1 ? 's' : ''}`;
}

export function DepartPage() {
  const { etape } = useParams();
  const [params] = useSearchParams();
  const choisi = GROUPES.find((g) => g === params.get('groupe'));
  const nombre = MACHINE_COUNTS.find((n) => String(n) === params.get('machines'));
  const { state } = useLocation();
  // Retour du téléphone depuis la séance ou son bilan : on ne repose pas les questions d'une séance déjà faite.
  if (useDejaEnCours(useLocalState(), (state as EtatDepart)?.depuis)) return <Navigate to="/" replace />;
  if (etape === 'groupe') return <ChoixGroupe key="groupe" />;
  if (!choisi) return <Navigate to="/depart/groupe" replace />; // lien incomplet : on reprend à la 1re question
  if (etape === 'nombre') return <ChoixNombre key="nombre" groupe={choisi} />;
  if (etape === 'programme') return <Programme key={`programme-${choisi}`} groupe={choisi} choisi={nombre} />;
  return <Navigate to="/depart/groupe" replace />;
}

function ChoixGroupe() {
  const navigate = useNavigate();
  const retour = useRetour('/');
  const local = useLocalState();
  const { suggestion } = useSuggestion(undefined, local);
  const conseille = suggestion?.split?.slug;
  // Le groupe conseillé en premier ; les autres gardent leur place.
  const ordre = [...GROUPES].sort((a, b) => Number(b === conseille) - Number(a === conseille));
  return (
    <Etape titre="Tu travailles quoi&nbsp;?" etape={1} total={TOTAL} onRetour={retour} retour="Revenir à l’accueil">
      <ul className="cartes">
        {ordre.map((g) => (
          <li key={g}>
            <button className="carte-groupe" type="button" onClick={() => navigate(`/depart/nombre?groupe=${g}`, { state: { depuis: new Date().getTime() } satisfies EtatDepart })}>
              <Corps2D principal={MUSCLES_DU_GROUPE[g]} />
              <b>{NOMS[g]}</b>
              {suggestion && <small>{depuis(suggestion.splits.find((s) => s.slug === g)?.lastWorkedAt ?? null)}</small>}
              {g === conseille && <span className="conseille">Conseillé</span>}
            </button>
          </li>
        ))}
      </ul>
    </Etape>
  );
}

/** Choix déjà fait sur ce téléphone, sinon l'intensité du profil (3, 4, 5), sinon 5. */
function useNombre() {
  const local = useLocalState();
  const { data: me } = useMe();
  const profil = machinesSelon(me?.intensity);
  return {
    nombre: local?.machineCount ?? profil ?? MACHINE_COUNT_DEFAULT,
    /** Pourquoi ce nombre est mis en avant ; rien si c'est seulement la valeur par défaut. */
    raison: local?.machineCount ? 'Comme d’habitude' : profil ? 'Selon ton intensité' : null,
  };
}

function ChoixNombre({ groupe }: { groupe: SplitSlug }) {
  const navigate = useNavigate();
  const { state } = useLocation();
  const retour = useRetour('/depart/groupe');
  const { nombre: habituel, raison } = useNombre();
  return (
    <Etape titre="Combien de machines&nbsp;?" etape={2} total={TOTAL} onRetour={retour}>
      <ul className="cartes cartes--nombre">
        {MACHINE_COUNTS.map((n) => (
          <li key={n}>
            <button
              className="carte-nombre"
              type="button"
              data-habituel={n === habituel || undefined}
              aria-label={n === 6 ? '6 ou plus' : `${n} machines`}
              aria-describedby={n === habituel && raison ? 'habituel' : undefined}
              onClick={() => {
                // Le choix part dans l'adresse : l'écran suivant ne dépend pas de l'écriture sur le téléphone,
                // qui ne fait que retenir l'habitude (un refus ne bloque rien).
                rememberMachineCount(n).catch(() => undefined);
                navigate(`/depart/programme?groupe=${groupe}&machines=${n}`, { state });
              }}
            >
              <b>{n === 6 ? '6+' : n}</b>
              {n === habituel && raison && <small id="habituel">{raison}</small>}
            </button>
          </li>
        ))}
      </ul>
    </Etape>
  );
}

const LIGNES_GABARIT = ['Tirage vertical', 'Rowing machine', 'Tirage horizontal', 'Curl pupitre', 'Curl marteau', 'Pull over'];

function Programme({ groupe, choisi }: { groupe: SplitSlug; choisi?: number }) {
  const retour = useRetour(`/depart/nombre?groupe=${groupe}`);
  const local = useLocalState();
  const habituel = useNombre().nombre;
  const nombre = choisi ?? habituel;
  const { suggestion, error, loading, refetch } = useSuggestion(groupe, local);
  const { lancer, enCours, echec } = useLancer();
  const [retirees, setRetirees] = useState<number[]>([]);
  const mode = useModeSquelette(loading);
  const split = suggestion?.split;
  // Le serveur en propose jusqu'à 6, dans l'ordre : la liste suit le choix sans rechargement.
  const machines = (suggestion?.exercises ?? []).filter((e) => !retirees.includes(e.id)).slice(0, nombre);

  if (!loading && !split) {
    return (
      <Etape titre={NOMS[groupe]} etape={3} total={TOTAL} onRetour={retour}>
        <Alerte bloc action={<button type="button" onClick={() => void refetch()}>Réessayer</button>}>
          {loadErrorText(error)}
        </Alerte>
      </Etape>
    );
  }
  return (
    <Etape
      titre={NOMS[groupe]}
      etape={3}
      total={TOTAL}
      onRetour={retour}
      squelette={{ mode, libelle: 'Chargement de la séance proposée' }}
      action={
        <button
          className="btn btn--action"
          type="button"
          onClick={() => split && void lancer(() => startSuggestedWorkout(machines, split))}
          disabled={enCours}
          aria-disabled={!split || undefined}
        >
          Commencer
        </button>
      }
    >
      {echec && <Alerte bloc>Séance non démarrée&nbsp;: le téléphone n’a pas pu l’enregistrer. Réessaie.</Alerte>}
      {loading ? (
        <ol className="programme" aria-hidden="true">
          {LIGNES_GABARIT.slice(0, nombre).map((nom) => (
            <li key={nom} className="machine">
              <Picto />
              <span className="machine__nom">
                <Sq>{nom}</Sq>
              </span>
            </li>
          ))}
        </ol>
      ) : machines.length > 0 ? (
        <ol className="programme" aria-label="Au programme">
          {machines.map((e) => (
            <li key={e.id} className="machine">
              <Picto id={e.picto} />
              <span className="machine__nom">
                {e.name}
                {e.last && ' '}
                {e.last && <small>{formatSet(e.last, e.kind)} la dernière fois</small>}
              </span>
              <button className="btn-ico" type="button" onClick={() => setRetirees([...retirees, e.id])} aria-label={`Retirer ${e.name}`}>
                <Icon name="croix" />
              </button>
            </li>
          ))}
        </ol>
      ) : (
        <p className="etape__note">Aucune machine&nbsp;: tu les ajoutes pendant la séance.</p>
      )}
      {!loading && nombre === 6 && machines.length > 0 && <p className="etape__note">Au-delà de 6, ajoute tes machines pendant la séance.</p>}
    </Etape>
  );
}
