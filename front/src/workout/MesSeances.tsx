import { useQuery } from '@tanstack/react-query';
import { useEffect, useId, useState } from 'react';
import { Navigate } from 'react-router';
import { apiGet, loadErrorText, type SavedExercise, type SavedWorkout } from '../api';
import { Alerte } from '../ui/Alerte';
import { Etape } from '../ui/Etape';
import { Feuille } from '../ui/Feuille';
import { Icon } from '../ui/Icon';
import { Picto } from '../ui/Picto';
import { Segments } from '../ui/Segments';
import { useRetour } from '../ui/useRetour';
import { createSaved, deleteSaved, rememberSaved, startSavedWorkout, updateSaved } from './actions';
import { ChoixMachine } from './ChoixMachine';
import { ConfirmButton } from './ConfirmButton';
import { formatSet, insecables } from './format';
import { cible, NOTE_REFAIRE, type RefaireChoix } from './refaire';
import type { LocalState } from './store';
import { useDejaEnCours, useLancer } from './useLancer';
import { useLocalState } from './useLocalState';

const NAME_MAX = 60; // SAVED_NAME_MAX côté serveur
const CHOIX: readonly { value: RefaireChoix; label: string }[] = [
  { value: 'moins', label: 'Moins' },
  { value: 'pareil', label: 'Pareil' },
  { value: 'plus', label: 'Plus' },
];

const jour = (iso: string) => new Date(iso).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' });
const machines = (n: number) => `${n} machine${n > 1 ? 's' : ''}`;
const detail = (s: SavedWorkout) => `${machines(s.exercises.length)} · ${s.lastDoneAt ? jour(s.lastDoneAt) : 'pas encore faite'}`;

/** Favorites d'abord, puis la plus récemment faite, puis la plus récente. */
const trier = (list: SavedWorkout[]) =>
  [...list].sort(
    (a, b) =>
      Number(b.isFavorite) - Number(a.isFavorite) ||
      (b.lastDoneAt ?? '').localeCompare(a.lastDoneAt ?? '') ||
      b.createdAt.localeCompare(a.createdAt),
  );

/** Liste du serveur gardée sur le téléphone ; sans réseau, la dernière reçue avec les changements en file. */
function useSaved(local: LocalState) {
  const pending = local.outbox.some((o) => o.path.startsWith('/saved-workouts'));
  const query = useQuery({
    queryKey: ['saved-workouts'],
    queryFn: () => apiGet<{ items: SavedWorkout[] }>('/saved-workouts'),
    enabled: !pending, // changements pas encore envoyés : la réponse serait en retard sur le téléphone
    gcTime: 0,
  });
  useEffect(() => {
    if (query.data) void rememberSaved(query.data.items);
  }, [query.data]);
  return { list: local.saved, error: local.saved ? null : query.error };
}

/** /mes-seances : la liste, puis « Refaire » (Moins, Pareil, Plus), préparer ou modifier. */
export function MesSeancesPage() {
  const local = useLocalState();
  if (useDejaEnCours(local)) return <Navigate to="/" replace />;
  return local ? <MesSeances local={local} /> : null;
}

function MesSeances({ local }: { local: LocalState }) {
  const retour = useRetour('/');
  const { lancer, enCours, echec } = useLancer();
  const { list, error } = useSaved(local);
  const [refaire, setRefaire] = useState<SavedWorkout | null>(null);
  const [edition, setEdition] = useState<SavedWorkout | 'nouvelle' | null>(null);
  const triees = trier(list ?? []);
  const favorites = triees.filter((s) => s.isFavorite);
  const autres = triees.filter((s) => !s.isFavorite);

  const rang = (s: SavedWorkout) => (
    <li key={s.id} className="seance-gardee">
      <span className="seance-gardee__nom">
        {insecables(s.name)}{' '}
        <small>{detail(s)}</small>
      </span>
      <span className="seance-gardee__actions">
        <button className="btn-ico fav" type="button" aria-pressed={s.isFavorite} aria-label={`${s.name} en favori`} onClick={() => void updateSaved(s.id, { isFavorite: !s.isFavorite })}>
          <Icon name="etoile" />
        </button>
        <button className="btn-ico" type="button" aria-label={`Modifier ${s.name}`} onClick={() => setEdition(s)}>
          <Icon name="crayon" />
        </button>
        <button className="btn refaire" type="button" onClick={() => setRefaire(s)} aria-label={`Refaire ${s.name}`}>
          Refaire
        </button>
      </span>
    </li>
  );

  return (
    <>
      <Etape
        titre="Mes séances"
        onRetour={retour}
        retour="Revenir à l’accueil"
        className="ecran-mes"
        action={
          <button className="btn btn--neutre" type="button" onClick={() => setEdition('nouvelle')}>
            <Icon name="plus" />
            Préparer une séance
          </button>
        }
      >
        {echec && <Alerte bloc>Séance non démarrée&nbsp;: le téléphone n’a pas pu l’enregistrer. Réessaie.</Alerte>}
        {error && !list && <p className="mes__note" role="alert">{loadErrorText(error)}</p>}
        {list && list.length === 0 && (
          <div className="vide">
            <strong>Aucune séance gardée.</strong>
            <p>À la fin d’une séance, «&nbsp;Garder dans Mes séances&nbsp;» la range ici.</p>
          </div>
        )}
        {triees.length > 0 && (
          <>
            <section className="mes" aria-label="Mes séances">
              {favorites.length > 0 && (
                <>
                  <h2 id="mes-favorites">Favorites</h2>
                  <ul aria-labelledby="mes-favorites">{favorites.map(rang)}</ul>
                </>
              )}
              {autres.length > 0 && (
                <>
                  <h2 id="mes-autres" className={favorites.length ? 'sous-titre' : undefined}>
                    {favorites.length ? 'Les autres' : 'Tes séances'}
                  </h2>
                  <ul aria-labelledby="mes-autres">{autres.map(rang)}</ul>
                </>
              )}
            </section>
          </>
        )}
      </Etape>
      {refaire && <RefaireSheet saved={refaire} starting={enCours} onClose={() => setRefaire(null)} onStart={(choix) => void lancer(() => startSavedWorkout(refaire, choix))} />}
      {edition && <EditSheet saved={edition === 'nouvelle' ? null : edition} onClose={() => setEdition(null)} />}
    </>
  );
}

/** Refaire : Moins, Pareil, Plus (défaut Plus), chaque machine avec la dernière fois et ce qui change. */
function RefaireSheet({ saved, starting, onClose, onStart }: { saved: SavedWorkout; starting: boolean; onClose: () => void; onStart: (choix: RefaireChoix) => void }) {
  const [choix, setChoix] = useState<RefaireChoix>('plus');
  return (
    <Feuille titre={`Refaire «\u00a0${insecables(saved.name)}\u00a0»`} onFermer={onClose}>
      <p className="feuille__note">{saved.lastDoneAt ? `Dernière fois le ${jour(saved.lastDoneAt)}` : 'Pas encore faite : les scores viennent de chaque machine.'}</p>
      <Segments options={CHOIX} value={choix} onChange={setChoix} label="Par rapport à la dernière fois" />
      <p className="feuille__note">{NOTE_REFAIRE[choix]}</p>
      <ol>
        {saved.exercises.map((e) => (
          <MachineCible key={e.exerciseId} exercise={e} choix={choix} />
        ))}
      </ol>
      <div className="feuille__actions">
        <button className="btn btn--action" type="button" onClick={() => onStart(choix)} disabled={starting || saved.exercises.length === 0}>
          Commencer
        </button>
      </div>
    </Feuille>
  );
}

function MachineCible({ exercise, choix }: { exercise: SavedExercise; choix: RefaireChoix }) {
  const target = cible(exercise, choix);
  return (
    <li className="machine">
      <Picto id={exercise.picto} />
      <span className="machine__nom">
        {exercise.name}{' '}
        <small>{exercise.last ? `Dernière fois ${formatSet(exercise.last, exercise.kind)}` : 'Première fois'}</small>
      </span>{' '}
      {target && (
        <b className="machine__perf">
          {formatSet(target, exercise.kind)}{' '}
          <small>{target.change}</small>
        </b>
      )}
    </li>
  );
}

/** Préparer une séance à l'avance, ou modifier une séance gardée (nom, machines, suppression). */
function EditSheet({ saved, onClose }: { saved: SavedWorkout | null; onClose: () => void }) {
  const id = useId();
  const [name, setName] = useState(saved?.name ?? '');
  const [list, setList] = useState<SavedExercise[]>(saved?.exercises ?? []);
  const [adding, setAdding] = useState(!saved);
  const [failed, setFailed] = useState(false);
  const trimmed = name.trim();
  const valid = trimmed.length > 0 && list.length > 0;

  const save = async () => {
    if (!valid) return;
    try {
      if (saved) await updateSaved(saved.id, { name: trimmed, exercises: list });
      else await createSaved({ name: trimmed, exercises: list });
      onClose();
    } catch {
      setFailed(true); // écriture sur le téléphone refusée
    }
  };

  return (
    <Feuille titre={saved ? 'Modifier la séance' : 'Préparer une séance'} onFermer={onClose}>
      <div className="champ">
        <label htmlFor={`${id}-nom`}>Nom</label>
        <input id={`${id}-nom`} value={name} maxLength={NAME_MAX} onChange={(e) => setName(e.target.value)} placeholder="Pecs du jeudi" autoComplete="off" required />
      </div>
      {list.length > 0 ? (
        <ol aria-label="Machines de la séance">
          {list.map((e) => (
            <li key={e.exerciseId} className="machine">
              <Picto id={e.picto} />
              <span className="machine__nom">{e.name}</span>
              <button className="btn-ico" type="button" aria-label={`Retirer ${e.name}`} onClick={() => setList(list.filter((x) => x.exerciseId !== e.exerciseId))}>
                <Icon name="croix" />
              </button>
            </li>
          ))}
        </ol>
      ) : (
        <p className="feuille__note">Ajoute au moins une machine.</p>
      )}
      {adding ? (
        <ChoixMachine
          excludeIds={list.map((e) => e.exerciseId)}
          onAdd={(e) => setList([...list, { exerciseId: e.id, name: e.name, kind: e.kind, picto: e.picto ?? null, last: e.last ?? null, stepKg: null }])}
        />
      ) : (
        <button className="btn btn--neutre" type="button" onClick={() => setAdding(true)}>
          <Icon name="plus" />
          Ajouter une machine
        </button>
      )}
      {failed && <p role="alert">Séance non enregistrée sur le téléphone. Vérifie l’espace libre puis réessaie.</p>}
      <div className="feuille__actions">
        {/* Pas de <form> : Entrée dans la recherche de machine n'enregistre pas la séance. */}
        <button className="btn btn--action" type="button" onClick={() => void save()} disabled={!valid}>
          Enregistrer
        </button>
        {saved && (
          <ConfirmButton
            label="Supprimer cette séance"
            warning="Elle sort de Mes séances. Les séances déjà faites restent dans l’historique."
            confirmLabel="Supprimer la séance gardée"
            onConfirm={async () => {
              await deleteSaved(saved.id);
              onClose();
            }}
          />
        )}
      </div>
    </Feuille>
  );
}
