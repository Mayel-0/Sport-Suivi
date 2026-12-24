import { useId, useState } from 'react';
import { loadErrorText, type Exercise } from '../api';
import { useDebounced, useExerciseSearch } from '../catalog';
import { NOM_COURT } from '../muscles';
import { Picto } from '../ui/Picto';
import { Sq, StatutChargement, useModeSquelette, ZoneSquelette } from '../ui/Squelette';
import { formatSet } from './format';

const SEARCH_DELAY_MS = 250;
const RESULTS_SHOWN = 12;
/** Lignes du gabarit pendant la recherche : la liste ne saute pas à l'arrivée des résultats. */
const LIGNES_GABARIT = ['Développé couché', 'Tirage vertical', 'Presse à cuisses', 'Élévations latérales'];

/** Filtres de la maquette (seance.html, « ajouter ») : un groupe = un ou plusieurs muscles principaux. */
export const GROUPES = [
  { slug: '', name: 'Tous', muscles: '' },
  { slug: 'pecs', name: 'Pecs', muscles: 'chest' },
  { slug: 'dos', name: 'Dos', muscles: 'lats,traps,lower_back' },
  { slug: 'jambes', name: 'Jambes', muscles: 'quads,hamstrings,glutes,calves,adductors,abductors' },
  { slug: 'epaules', name: 'Épaules', muscles: 'shoulders' },
  { slug: 'bras', name: 'Bras', muscles: 'biceps,triceps,forearms' },
  { slug: 'abdos', name: 'Abdos', muscles: 'abs' },
] as const;

interface ChoixMachineProps {
  /** Machines déjà dans la séance : jamais reproposées. */
  excludeIds: readonly number[];
  onAdd: (exercise: Exercise) => void;
}

/**
 * Choix d'une machine : recherche, filtre par groupe, « Tes machines » (avec la dernière fois) puis
 * « Catalogue ». Sert à la feuille d'ajout et à la page d'une séance perso vide.
 */
export function ChoixMachine({ excludeIds, onAdd }: ChoixMachineProps) {
  const id = useId();
  const [q, setQ] = useState('');
  const [groupe, setGroupe] = useState('');
  const query = useDebounced(q.trim(), SEARCH_DELAY_MS);
  const muscle = GROUPES.find((g) => g.slug === groupe)?.muscles ?? '';
  const search = useExerciseSearch({ q: query, muscle });
  const mode = useModeSquelette(search.isPending);
  const results = (search.data?.pages[0].items ?? []).filter((e) => !excludeIds.includes(e.id)).slice(0, RESULTS_SHOWN);
  // Le serveur classe déjà les machines faites en premier : « Tes machines » = celles avec une dernière fois.
  const tes = results.filter((e) => e.last);
  const autres = results.filter((e) => !e.last);

  return (
    <div className="choix-machine">
      <div className="champ">
        <label htmlFor={`${id}-q`} className="visuellement-cache">
          Chercher
        </label>
        <input id={`${id}-q`} type="search" placeholder="Chercher une machine" value={q} onChange={(e) => setQ(e.target.value)} autoComplete="off" />
      </div>
      <div className="filtres" role="group" aria-label="Groupe musculaire">
        {GROUPES.map((g) => (
          <button key={g.slug} type="button" aria-pressed={g.slug === groupe} onClick={() => setGroupe(g.slug)}>
            {g.name}
          </button>
        ))}
      </div>
      {search.isPending && (
        <ZoneSquelette value={mode}>
          <StatutChargement mode={mode} libelle="Recherche des machines" />
          <ul aria-hidden="true" inert>
            {LIGNES_GABARIT.map((nom) => (
              <li key={nom} className="machine">
                <Picto />
                <span className="machine__nom">
                  <Sq>{nom}</Sq>{' '}
                  <small>
                    <Sq>Grand dorsal</Sq>
                  </small>
                </span>
              </li>
            ))}
          </ul>
        </ZoneSquelette>
      )}
      {search.error && !search.data && <p role="alert">{loadErrorText(search.error)}</p>}
      {search.data && results.length === 0 && <p role="status">Aucune machine trouvée.</p>}
      {results.length > 0 && (
        <div className="choix-machine__listes">
          {tes.length > 0 && <Liste titre="Tes machines" items={tes} onAdd={onAdd} />}
          {autres.length > 0 && <Liste titre="Catalogue" items={autres} onAdd={onAdd} />}
        </div>
      )}
    </div>
  );
}

function Liste({ titre, items, onAdd }: { titre: string; items: Exercise[]; onAdd: (exercise: Exercise) => void }) {
  const id = useId();
  return (
    <>
      <h3 id={id}>{titre}</h3>
      <ul aria-labelledby={id}>
        {items.map((exercise) => (
          <li key={exercise.id}>
            <button className="machine" type="button" onClick={() => onAdd(exercise)} aria-label={`Ajouter ${exercise.name}`}>
              <Picto id={exercise.picto} />
              <span className="machine__nom">
                {exercise.name}{' '}
                <small>{exercise.primaryMuscles.map((m) => NOM_COURT[m.slug] ?? m.name).join(', ') || exercise.equipmentName}</small>
              </span>{' '}
              {exercise.last ? (
                <b className="machine__perf">{formatSet(exercise.last, exercise.kind)}</b>
              ) : (
                <span className="machine__perf machine__perf--neuf">Première fois</span>
              )}
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}
