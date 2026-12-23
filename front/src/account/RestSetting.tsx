import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useId } from 'react';
import { apiPatch, loadErrorText, type Me } from '../api';
import { ME_KEY } from '../auth';
import { Alerte } from '../ui/Alerte';

/** Choix proposés ; le serveur accepte de 0 à 168 h. */
const REST_OPTIONS = [24, 36, 48, 72, 96];
export const REST_HOURS_DEFAULT = 48;

/** Repos avant de reproposer un groupe : enregistré dans le compte, utilisé par la proposition. */
export function RestSetting({ current }: { current: number }) {
  const id = useId();
  const queryClient = useQueryClient();
  const save = useMutation({
    mutationFn: (restHours: number) => apiPatch<Me>('/me', { restHours }),
    onSuccess: async (me) => {
      queryClient.setQueryData(ME_KEY, me);
      await queryClient.invalidateQueries({ queryKey: ['workouts', 'suggestion'] });
    },
  });
  const shown = save.isPending ? save.variables : current;
  const options = REST_OPTIONS.includes(current) ? REST_OPTIONS : [...REST_OPTIONS, current].toSorted((a, b) => a - b);

  return (
    <>
      <div className="ligne">
        <label htmlFor={id}>Repos avant de reproposer un groupe</label>
        <select id={id} value={shown} disabled={save.isPending} onChange={(e) => save.mutate(Number(e.target.value))}>
          {options.map((h) => (
            <option key={h} value={h}>
              {h} h
            </option>
          ))}
        </select>
      </div>
      {save.error && <Alerte bloc>Réglage non enregistré. {loadErrorText(save.error)}</Alerte>}
    </>
  );
}
