import { useMutation, useQueryClient } from '@tanstack/react-query';
import { refreshPack } from '../offline/pack';
import { useId, useState, type FormEvent } from 'react';
import { apiPut, loadErrorText, type ExerciseStats } from '../api';
import { Alerte } from '../ui/Alerte';
import { formatKg } from '../workout/format';
import { ecrireNombre, lireNombre } from '../workout/Reglage';

/** Même borne que le serveur (INCREMENT_MAX_KG). */
const CRAN_MAX_KG = 100;

/** Cran saisi valide (0,01 à 100 kg, 2 décimales), sinon null. */
export function lireCran(texte: string): number | null {
  const n = lireNombre(texte);
  if (!Number.isFinite(n) || n <= 0 || n > CRAN_MAX_KG) return null;
  return Math.round(n * 100) / 100;
}

/**
 * « Cran de la machine » (guide, décision 3) : facultatif, propre au compte, jamais demandé pendant la
 * séance. Il passe avant le cran appris de l'historique ; vide, l'app continue d'apprendre seule.
 */
export function CranMachine({ exerciseId, stats }: { exerciseId: number; stats: ExerciseStats }) {
  const id = useId();
  const client = useQueryClient();
  const regle = stats.incrementKg ?? null;
  const [texte, setTexte] = useState(regle !== null ? ecrireNombre(regle) : '');
  const valeur = texte.trim() === '' ? null : lireCran(texte);
  const invalide = texte.trim() !== '' && valeur === null;
  const enregistrer = useMutation({
    mutationFn: (incrementKg: number | null) => apiPut(`/exercises/${exerciseId}/increment`, { incrementKg }),
    onSuccess: () => {
      void refreshPack({ force: true });
      return client.invalidateQueries({ queryKey: ['exercise-stats', String(exerciseId)] });
    },
  });
  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!invalide) enregistrer.mutate(valeur);
  };
  const appris = regle === null && stats.stepKg ? `Appris de tes séances\u00a0: ${formatKg(stats.stepKg)}.` : null;
  return (
    <form className="cran" onSubmit={onSubmit} aria-labelledby={`${id}-titre`}>
      <h2 id={`${id}-titre`}>Cran de la machine</h2>
      <p className="cran__aide" id={`${id}-aide`}>
        Facultatif. Le plus petit écart de charge sur cette machine : il sert aux séries progressives et dégressives.{' '}
        {appris ?? (regle === null ? 'Sans lui, l’app l’apprend dès deux charges différentes.' : '')}
      </p>
      <div className="cran__ligne">
        <label htmlFor={`${id}-kg`}>kg</label>
        <input id={`${id}-kg`} inputMode="decimal" value={texte} onChange={(e) => setTexte(e.target.value)} aria-describedby={`${id}-aide`} aria-invalid={invalide || undefined} autoComplete="off" />
        <button className="btn btn--neutre" type="submit" disabled={invalide || enregistrer.isPending || valeur === regle}>
          {valeur === null && regle !== null ? 'Retirer' : 'Enregistrer'}
        </button>
      </div>
      {invalide && <p className="cran__aide">Un nombre entre 0,01 et {CRAN_MAX_KG} kg.</p>}
      {enregistrer.isSuccess && !enregistrer.isPending && <p className="cran__aide" role="status">Cran enregistré.</p>}
      {enregistrer.error && <Alerte bloc>Cran non enregistré. {loadErrorText(enregistrer.error)}</Alerte>}
    </form>
  );
}
