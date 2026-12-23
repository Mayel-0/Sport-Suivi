import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { loadErrorText, type Exercise } from '../api';
import { useDebounced, useExerciseSearch, useMuscleGroups } from '../catalog';
import { CreateExerciseSheet } from './CreateExerciseSheet';
import { Alerte } from '../ui/Alerte';
import { Corps2D, VUE_PAR_MUSCLE } from '../ui/Corps2D';
import { Icon } from '../ui/Icon';
import { formatSet } from '../workout/format';
import { MATERIEL, NOM_COURT } from '../muscles';
import { Page } from './Page';

const SEARCH_DELAY_MS = 300;
type Filtre = 'q' | 'muscle' | 'equipment';

/** Catalogue. Les filtres vivent dans l'URL : retour depuis une fiche = même liste. */
export function ExercisesPage() {
  const [params, setParams] = useSearchParams();
  const q = params.get('q') ?? '';
  const muscle = params.get('muscle') ?? '';
  const equipment = params.get('equipment') ?? '';
  const search = useExerciseSearch({ q: useDebounced(q.trim(), SEARCH_DELAY_MS), muscle, equipment });
  const { data: groups } = useMuscleGroups();
  const [creating, setCreating] = useState(false);

  const setFilter = (name: Filtre, value: string) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (value) next.set(name, value);
        else next.delete(name);
        return next;
      },
      { replace: true },
    );

  const items = search.data?.pages.flatMap((page) => page.items) ?? [];
  const total = search.data?.pages[0]?.total ?? 0;
  const faits = items.filter((e) => e.last);
  const autres = items.filter((e) => !e.last);

  return (
    <Page
      title="Exercices"
      className="ecran-catalogue"
      entete={
        <form role="search" className="recherche" onSubmit={(e) => e.preventDefault()}>
          <Icon name="loupe" />
          <input
            type="search"
            value={q}
            onChange={(e) => setFilter('q', e.target.value)}
            placeholder="Chercher une machine"
            aria-label="Chercher une machine"
            autoComplete="off"
            enterKeyHint="search"
          />
        </form>
      }
    >
      <div className="filtres filtres--groupes" role="group" aria-label="Groupe musculaire">
        {groups?.map((g) => (
          <button key={g.slug} type="button" aria-pressed={muscle === g.slug} onClick={() => setFilter('muscle', muscle === g.slug ? '' : g.slug)}>
            {NOM_COURT[g.slug] ?? g.name}
          </button>
        ))}
      </div>
      <div className="filtres" role="group" aria-label="Matériel">
        <button type="button" aria-pressed={!equipment} onClick={() => setFilter('equipment', '')}>
          Tout
        </button>
        {MATERIEL.map(([code, nom]) => (
          <button key={code} type="button" aria-pressed={equipment === code} onClick={() => setFilter('equipment', code)}>
            {nom}
          </button>
        ))}
      </div>

      {search.isPending && (
        <p className="etat" role="status">
          Chargement…
        </p>
      )}
      {search.isError && !search.data && (
        <div className="etat">
          <Alerte
            bloc
            action={
              <button type="button" onClick={() => search.refetch()}>
                Réessayer
              </button>
            }
          >
            {loadErrorText(search.error)}
          </Alerte>
        </div>
      )}
      {search.data && items.length === 0 && (
        <div className="vide" role="status">
          <p>{q.trim() ? `Rien pour « ${q.trim()} »` : 'Aucun exercice pour ces filtres'}</p>
          <p>Une machine de ta salle n’est pas dans la liste ? Crée-la : ses PR resteront à part.</p>
          <button className="btn" type="button" onClick={() => setCreating(true)}>
            Créer ma machine
          </button>
        </div>
      )}
      {search.data && items.length > 0 && (
        <p className="visuellement-cache" role="status">
          {total} exercice{total > 1 ? 's' : ''}
        </p>
      )}
      {items.length > 0 && (
        <div className="liste">
          <ListeSection titre="Déjà faits" items={faits} />
          <ListeSection titre="Les autres" items={autres} />
          {search.hasNextPage && (
            <button className="btn btn--neutre plus" type="button" onClick={() => search.fetchNextPage()} disabled={search.isFetchingNextPage}>
              {search.isFetchingNextPage ? 'Chargement…' : 'Afficher plus'}
            </button>
          )}
          {search.isFetchNextPageError && <Alerte bloc>{loadErrorText(search.error)}</Alerte>}
          <button className="lien creer" type="button" onClick={() => setCreating(true)}>
            Créer ma machine
          </button>
        </div>
      )}
      {creating && <CreateExerciseSheet nomPropose={q.trim()} muscle={muscle} onClose={() => setCreating(false)} />}
    </Page>
  );
}

function ListeSection({ titre, items }: { titre: string; items: Exercise[] }) {
  if (!items.length) return null;
  const id = `liste-${titre === 'Déjà faits' ? 'faits' : 'autres'}`;
  return (
    <section aria-labelledby={id}>
      <h2 id={id}>{titre}</h2>
      <ul>
        {items.map((exercise) => (
          <li key={exercise.id}>
            <Link to={`/exercices/${exercise.id}`}>
              <Corps2D
                principal={exercise.primaryMuscles.map((m) => m.slug)}
                secondaires={exercise.secondaryMuscles.map((m) => m.slug)}
                vues={[VUE_PAR_MUSCLE[exercise.primaryMuscles[0]?.slug] ?? 'face']}
              />
              <span>
                {exercise.name}
                <small>{[exercise.equipmentName, exercise.isCustom && 'ma machine'].filter(Boolean).join(' · ')}</small>
              </span>
              {exercise.last && <b>{formatSet(exercise.last)}</b>}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
