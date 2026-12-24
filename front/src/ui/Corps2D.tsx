import { BODY_SILHOUETTES, MUSCLE_PATHS } from '@movekit-dev/muscle-map/core';

/** Nos 16 codes muscles → noms MoveKit (les abducteurs n'ont pas de tracé : fessiers). */
const MOVEKIT: Record<string, string> = {
  chest: 'Chest', shoulders: 'Shoulders', biceps: 'Biceps', triceps: 'Triceps', forearms: 'Forearms',
  traps: 'Trapezius', lats: 'Back', lower_back: 'Lower Back', abs: 'Core', glutes: 'Glutes',
  quads: 'Quadriceps', hamstrings: 'Hamstrings', adductors: 'Adductors', abductors: 'Glutes', calves: 'Calves', neck: 'Neck',
};
/** Vue où chaque muscle se voit le mieux (corps 2D de secours, une vue à la fois). */
export const VUE_PAR_MUSCLE: Record<string, Vue> = {
  chest: 'face', shoulders: 'face', biceps: 'face', triceps: 'dos', forearms: 'face', traps: 'dos', lats: 'dos',
  lower_back: 'dos', abs: 'face', glutes: 'dos', quads: 'face', hamstrings: 'dos', adductors: 'face', abductors: 'dos', calves: 'dos', neck: 'face',
};

export type Vue = 'face' | 'dos';
const COTE = { face: 'front', dos: 'back' } as const;

interface Corps2DProps {
  principal: string[];
  secondaires?: string[];
  vues?: Vue[];
  /** Pieds calés en bas de la zone (accueil, sur l'ombre en points). */
  enBas?: boolean;
  /** Bilan : teinte 1 à 4 par muscle (nombre de machines), 0 ou absent = gris. Remplace principal / secondaires. */
  niveaux?: Record<string, number>;
  /** Légende sous chaque vue (« Face », « Dos »). */
  legendes?: boolean;
  className?: string;
}

/** Corps de face et de dos, tracés @movekit-dev/muscle-map (MIT), couleurs du thème. Décoratif. */
export function Corps2D({ principal, secondaires = [], vues = ['face', 'dos'], enBas = false, className = 'corps', niveaux, legendes = false }: Corps2DProps) {
  const fort = new Set(principal.map((m) => MOVEKIT[m]));
  const moyen = new Set(secondaires.map((m) => MOVEKIT[m]));
  // Deux codes sur un même tracé (fessiers, abducteurs) : la teinte la plus forte.
  const teinte = new Map<string, number>();
  for (const [m, n] of Object.entries(niveaux ?? {})) teinte.set(MOVEKIT[m], Math.max(n, teinte.get(MOVEKIT[m]) ?? 0));
  const classe = (muscle: string) => {
    if (niveaux) return teinte.get(muscle) ? ` corps__muscle--b${teinte.get(muscle)}` : '';
    return fort.has(muscle) ? ' corps__muscle--principal' : moyen.has(muscle) ? ' corps__muscle--secondaire' : '';
  };
  return (
    <div className={className} aria-hidden="true">
      {vues.map((vue) => {
        const cote = COTE[vue];
        const s = BODY_SILHOUETTES[cote];
        return (
          <figure key={vue} className="corps__figure" data-vue={vue}>
            <svg viewBox="0 0 240 520" className="corps__vue" preserveAspectRatio={enBas ? 'xMidYMax meet' : undefined}>
              <path d={s.body} className="corps__peau" />
              <path d={s.head} className="corps__peau" />
              {s.ears.map((d) => (
                <path key={d} d={d} className="corps__peau" />
              ))}
              {Object.entries(MUSCLE_PATHS[cote]).map(([muscle, traces]) => {
                const role = classe(muscle);
                return (traces as readonly string[]).map((d) => <path key={d} d={d} className={`corps__muscle${role}`} />);
              })}
              {s.accents.map((d) => (
                <path key={d} d={d} className={d.trim().endsWith('Z') ? 'corps__accent' : 'corps__trait'} />
              ))}
            </svg>
            {legendes && <figcaption>{vue === 'face' ? 'Face' : 'Dos'}</figcaption>}
          </figure>
        );
      })}
    </div>
  );
}
