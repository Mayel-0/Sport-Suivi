import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { loadErrorText, type Exercise } from '../api';
import { useDebounced, useExerciseSearch, useMuscleGroups } from '../catalog';
import { CreateExerciseSheet } from './CreateExerciseSheet';
import { Alerte } from '../ui/Alerte';
import { Corps2D, VUE_PAR_MUSCLE } from '../ui/Corps2D';
import { Icon } from '../ui/Icon';
import { Sq, StatutChargement, useModeSquelette, ZoneSquelette } from '../ui/Squelette';
import { formatSet } from '../workout/format';
import { MATERIEL, NOM_COURT } from '../muscles';
import { Page } from './Page';

const SEARCH_DELAY_MS = 300;
type Filtre = 'q' | 'muscle' | 'equipment';

const facticeExo = (id: number, name: string, equipmentName: string, last: Exercise['last'] = null): Exercise => ({
  id,
  name,
  originalName: null,
  equipment: null,
  equipmentName,
  kind: 'weighted',
  isCustom: false,
  primaryMuscles: [],
  secondaryMuscles: [],
  portions: [],
  last,
});
/** Gabarit du chargement (catalogue.html, état « chargement ») : corps neutres, textes en barres. */
const FAITS_FACTICES = [
  facticeExo(-1, 'Presse pectorale', 'Machine', { weightKg: 60, reps: 8 }),
  facticeExo(-2, 'Développé couché', 'Barre', { weightKg: 70, reps: 5 }),
  facticeExo(-3, 'Écarté à la poulie', 'Poulie', { weightKg: 15, reps: 12 }),
];
const AUTRES_FACTICES = [
  facticeExo(-4, 'Développé couché incliné haltères', 'Haltères'),
  facticeExo(-5, 'Pompes', 'Poids du corps'),
  facticeExo(-6, 'Pec deck', 'Machine'),
];

/** Catalogue. Les filtres vivent dans l'URL : retour depuis une fiche = même liste. */
export function ExercisesPage() {
  const [params, setParams] = useSearchParams();
  const q = params.get('q') ?? '';
  const muscle = params.get('muscle') ?? '';
  const equipment = params.get('equipment') ?? '';
  const search = useExerciseSearch({ q: useDebounced(q.trim(), SEARCH_DELAY_MS), muscle, equipment });
  const { data: groups } = useMuscleGroups();
  const [creating, setCreating] = useState(false);
  const mode = useModeSquelette(search.isPending);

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
        <ZoneSquelette value={mode}>
          <div className="liste" key="squelette" aria-busy="true" inert>
            <ListeSection titre="Déjà faits" items={FAITS_FACTICES} />
            <ListeSection titre="Les autres" items={AUTRES_FACTICES} />
          </div>
          <StatutChargement mode={mode} libelle="Chargement des exercices" />
        </ZoneSquelette>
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
          <ZoneSquelette value={mode}>
            <ListeSection titre="Déjà faits" items={faits} />
            <ListeSection titre="Les autres" items={autres} />
          </ZoneSquelette>
          {search.hasNextPage && (
            <button
              className="btn btn--neutre plus"
              type="button"
              onClick={() => search.fetchNextPage()}
              disabled={search.isFetchingNextPage}
              aria-busy={search.isFetchingNextPage || undefined}
            >
              Afficher plus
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
      <h2 id={id}>
        <Sq>{titre}</Sq>
      </h2>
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
                <Sq>
                  {exercise.name}{' '}
                  <small>{[exercise.equipmentName, exercise.isCustom && 'ma machine'].filter(Boolean).join(' · ')}</small>
                </Sq>
              </span>{' '}
              {exercise.last && (
                <b>
                  <Sq>{formatSet(exercise.last, exercise.kind)}</Sq>
                </b>
              )}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
