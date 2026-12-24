import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useId, useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { apiDelete, apiPatch, apiPost, loadErrorText, NetworkError, type BodyWeight } from '../api';
import { formatJour, rememberWeights, sortWeights, today, useWeights, WEIGHTS_KEY } from '../account/poids';
import { formatPoids, lireNombre, WEIGHT_KG } from '../account/profil';
import { Alerte } from '../ui/Alerte';
import { Icon } from '../ui/Icon';
import { Page } from './Page';

const HORS_BORNES = `Poids en kg, entre ${WEIGHT_KG.min} et ${WEIGHT_KG.max}.`;
const echec = (err: unknown) =>
  err instanceof NetworkError ? 'Pas de connexion réseau : pas enregistré. Ta saisie reste là, réessaie.' : 'Pas enregistré. Réessaie.';

/** Poids lu dans le champ, ou le message à afficher. */
function lirePoids(text: string): number | string {
  const kg = lireNombre(text);
  return kg !== null && kg >= WEIGHT_KG.min && kg <= WEIGHT_KG.max ? kg : HORS_BORNES;
}

function useSetWeights() {
  const queryClient = useQueryClient();
  return (update: (items: BodyWeight[]) => BodyWeight[]) =>
    queryClient.setQueryData<BodyWeight[]>(WEIGHTS_KEY, (items = []) => rememberWeights(sortWeights(update(items))));
}

/** Champs poids + date, partagés par l'ajout et la correction. */
function ChampsPesee({ poids, jour, onPoids, onJour, erreur }: { poids: string; jour: string; onPoids: (v: string) => void; onJour: (v: string) => void; erreur?: string }) {
  const id = useId();
  return (
    <>
      <div className="pesee__champs">
        <div className="champ unite">
          <label htmlFor={`${id}-kg`}>Poids</label>
          <input
            id={`${id}-kg`}
            inputMode="decimal"
            autoComplete="off"
            value={poids}
            onChange={(e) => onPoids(e.target.value)}
            aria-invalid={!!erreur || undefined}
            aria-describedby={erreur ? `${id}-err` : undefined}
          />
          <span aria-hidden="true">kg</span>
        </div>
        <div className="champ">
          <label htmlFor={`${id}-jour`}>Date</label>
          <input id={`${id}-jour`} type="date" value={jour} max={today()} onChange={(e) => onJour(e.target.value)} />
        </div>
      </div>
      {erreur && (
        <Alerte bloc id={`${id}-err`}>
          {erreur}
        </Alerte>
      )}
    </>
  );
}

function AjoutPesee() {
  const setWeights = useSetWeights();
  const [poids, setPoids] = useState('');
  const [jour, setJour] = useState(today);
  const [erreur, setErreur] = useState<string>();
  const add = useMutation({
    mutationFn: (body: { weightKg: number; measuredOn: string }) => apiPost<BodyWeight>('/me/weights', body),
    onSuccess: (added) => {
      setWeights((items) => [added, ...items]);
      setPoids('');
    },
  });
  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    const kg = lirePoids(poids);
    setErreur(typeof kg === 'string' ? kg : undefined);
    if (typeof kg === 'number' && !add.isPending) add.mutate({ weightKg: kg, measuredOn: jour || today() });
  };
  return (
    <form className="bloc pesee" onSubmit={onSubmit} noValidate aria-labelledby="poids-ajout">
      <h2 id="poids-ajout">Nouvelle pesée</h2>
      <ChampsPesee poids={poids} jour={jour} onPoids={setPoids} onJour={setJour} erreur={erreur} />
      {add.error && <Alerte bloc>{echec(add.error)}</Alerte>}
      <button className="btn btn--encre" type="submit" aria-busy={add.isPending || undefined}>
        {add.isPending ? 'Ajout…' : 'Ajouter'}
      </button>
    </form>
  );
}

/** Courbe simple, sans objectif ni couleur bonne ou mauvaise : la suite des pesées, de la plus ancienne à la plus récente. */
function Courbe({ items }: { items: BodyWeight[] }) {
  if (items.length < 2) return null;
  const points = items.toReversed();
  const kgs = points.map((p) => p.weightKg);
  const min = Math.min(...kgs);
  const span = Math.max(Math.max(...kgs) - min, 1);
  const [W, H, PAD] = [320, 120, 8];
  const coords = points.map((p, i) => [PAD + (i * (W - 2 * PAD)) / (points.length - 1), PAD + ((Math.max(...kgs) - p.weightKg) * (H - 2 * PAD)) / span]);
  const first = points[0];
  const last = points.at(-1)!;
  return (
    <figure className="courbe">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={`Courbe du poids, ${points.length} pesées : ${formatPoids(first.weightKg)} le ${formatJour(first.measuredOn)}, ${formatPoids(last.weightKg)} le ${formatJour(last.measuredOn)}.`}
        preserveAspectRatio="none"
      >
        <polyline points={coords.map((c) => c.join(',')).join(' ')} />
      </svg>
      <figcaption>
        <span>{formatJour(first.measuredOn)}</span>
        <span>{formatJour(last.measuredOn)}</span>
      </figcaption>
    </figure>
  );
}

function LignePesee({ item }: { item: BodyWeight }) {
  const setWeights = useSetWeights();
  const [edit, setEdit] = useState(false);
  const [poids, setPoids] = useState(String(item.weightKg).replace('.', ','));
  const [jour, setJour] = useState(item.measuredOn);
  const [erreur, setErreur] = useState<string>();
  const fix = useMutation({
    mutationFn: (body: { weightKg: number; measuredOn: string }) => apiPatch<BodyWeight>(`/me/weights/${item.id}`, body),
    onSuccess: (fixed) => {
      setWeights((items) => items.map((w) => (w.id === fixed.id ? fixed : w)));
      setEdit(false);
    },
  });
  const remove = useMutation({
    mutationFn: () => apiDelete<void>(`/me/weights/${item.id}`),
    onSuccess: () => setWeights((items) => items.filter((w) => w.id !== item.id)),
  });

  if (!edit) {
    return (
      <li className="pesee__ligne">
        <span>{formatJour(item.measuredOn)}</span>{' '}
        <b>{formatPoids(item.weightKg)}</b>
        <button className="btn-ico" type="button" onClick={() => setEdit(true)} aria-label={`Corriger la pesée du ${formatJour(item.measuredOn)}`}>
          <Icon name="crayon" />
        </button>
      </li>
    );
  }
  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    const kg = lirePoids(poids);
    setErreur(typeof kg === 'string' ? kg : undefined);
    if (typeof kg === 'number' && !fix.isPending) fix.mutate({ weightKg: kg, measuredOn: jour || item.measuredOn });
  };
  const err = fix.error ?? remove.error;
  return (
    <li className="pesee__ligne pesee__ligne--edit">
      <form className="pesee" onSubmit={onSubmit} noValidate aria-label={`Corriger la pesée du ${formatJour(item.measuredOn)}`}>
        <ChampsPesee poids={poids} jour={jour} onPoids={setPoids} onJour={setJour} erreur={erreur} />
        {err && <Alerte bloc>{echec(err)}</Alerte>}
        <div className="pesee__actions">
          <button className="btn btn--encre" type="submit" aria-busy={fix.isPending || undefined}>
            Enregistrer
          </button>
          <button className="btn btn--neutre" type="button" onClick={() => remove.mutate()} aria-busy={remove.isPending || undefined}>
            Supprimer
          </button>
          <button className="btn btn--neutre" type="button" onClick={() => setEdit(false)}>
            Annuler
          </button>
        </div>
      </form>
    </li>
  );
}

const retour = (
  <Link className="btn-ico tete__retour" to="/profil" aria-label="Retour au profil">
    <Icon name="retour" />
  </Link>
);

/** /profil/poids : pesées datées, ajout, courbe, correction et suppression. Rien d'autre : ni objectif, ni IMC, ni rappel. */
export function PoidsPage() {
  const { data: items, error, isPending, refetch } = useWeights();
  return (
    <Page title="Poids" avant={retour} className="ecran-profil ecran-poids">
      <AjoutPesee />
      <section className="bloc" aria-labelledby="poids-liste">
        <h2 id="poids-liste">Tes pesées</h2>
        {error && !items && (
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
        )}
        {isPending && !items && <p className="bloc__note">Chargement…</p>}
        {items?.length === 0 && <p className="bloc__note">Aucune pesée pour l’instant.</p>}
        {items && items.length > 0 && (
          <>
            <Courbe items={items} />
            <ul className="pesees">
              {items.map((item) => (
                <LignePesee key={item.id} item={item} />
              ))}
            </ul>
          </>
        )}
      </section>
    </Page>
  );
}
