import { useMutation, useQueryClient } from '@tanstack/react-query';
import { refreshPack } from '../offline/pack';
import { useId, useState } from 'react';
import { useNavigate } from 'react-router';
import { ApiError, apiPost, loadErrorText, type Exercise } from '../api';
import { useMuscleGroups } from '../catalog';
import { MATERIEL, NOM_COURT } from '../muscles';
import { Alerte } from '../ui/Alerte';
import { Feuille } from '../ui/Feuille';

const NAME_MAX = 80;

interface CreateExerciseSheetProps {
  /** Recherche en cours : souvent le nom de la machine. */
  nomPropose: string;
  /** Groupe filtré : muscle principal proposé. */
  muscle: string;
  onClose: () => void;
}

/** Machine perso (« Presse, salle de Bordeaux ») : ses PR restent séparés de ceux du catalogue. */
export function CreateExerciseSheet({ nomPropose, muscle, onClose }: CreateExerciseSheetProps) {
  const id = useId();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data: groups } = useMuscleGroups();
  const [name, setName] = useState(nomPropose);
  const [equipment, setEquipment] = useState('machine');
  const [primary, setPrimary] = useState(muscle);

  const create = useMutation({
    mutationFn: () => apiPost<Exercise>('/exercises', { name: name.trim(), equipment, primaryMuscles: [primary] }),
    onSuccess: async (exercise) => {
      await refreshPack({ force: true }); // la recherche se fait dans le paquet du téléphone
      await queryClient.invalidateQueries({ queryKey: ['exercises'] });
      navigate(`/exercices/${exercise.id}`);
    },
  });
  const onSubmit = () => {
    if (name.trim() && primary) create.mutate();
  };
  const error = create.error instanceof ApiError && create.error.status === 400 ? `${create.error.message}.` : create.error && loadErrorText(create.error);

  return (
    <Feuille titre="Créer ma machine" onFermer={onClose} onSubmit={onSubmit}>
      <div className="champ">
        <label htmlFor={`${id}-nom`}>Nom</label>
        <input id={`${id}-nom`} value={name} onChange={(e) => setName(e.target.value)} maxLength={NAME_MAX} placeholder="Presse, salle de Bordeaux" required autoComplete="off" />
      </div>
      <div className="champ">
        <label htmlFor={`${id}-materiel`}>Matériel</label>
        <select id={`${id}-materiel`} value={equipment} onChange={(e) => setEquipment(e.target.value)}>
          {MATERIEL.map(([code, nom]) => (
            <option key={code} value={code}>
              {nom}
            </option>
          ))}
        </select>
      </div>
      <div className="champ">
        <label htmlFor={`${id}-muscle`}>Muscle principal</label>
        <select id={`${id}-muscle`} value={primary} onChange={(e) => setPrimary(e.target.value)} required>
          <option value="">Choisis un muscle</option>
          {groups?.map((g) => (
            <option key={g.slug} value={g.slug}>
              {NOM_COURT[g.slug] ?? g.name}
            </option>
          ))}
        </select>
      </div>
      {error && <Alerte bloc>{error}</Alerte>}
      <div className="feuille__actions">
        <button className="btn btn--action" type="submit" disabled={!name.trim() || !primary || create.isPending}>
          {create.isPending ? 'Création…' : 'Créer la machine'}
        </button>
        <button className="btn btn--neutre" type="button" onClick={onClose}>
          Annuler
        </button>
      </div>
    </Feuille>
  );
}
