// Icônes des maquettes de Léa (trait 2 px, couleur du texte).
const PATHS = {
  actualiser: ['M20 12a8 8 0 1 1-2.34-5.66', 'M20 4v5h-5'],
  alerte: ['M12 3l10 18H2z', 'M12 10v5M12 18h.01'],
  attente: ['M12 8v4l3 2'],
  crayon: ['M4 20l4-1 11-11-3-3L5 16z', 'M14 7l3 3'],
  constant: ['M3 12h22M3 7v10M25 7v10'],
  croix: ['M6 6l12 12M18 6L6 18'],
  degressif: ['M3 4h6v6h6v6h6v5', 'M19 21h4v-4'],
  etoile: ['M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.8l-5.2 2.8 1-5.8-4.3-4.1 5.9-.8z'],
  fleche: ['M5 12h14M13 6l6 6-6 6'],
  haltere: ['M6 7v10M3 9v6M18 7v10M21 9v6M6 12h12'],
  hors: ['M3 3l18 18M8.5 16.5a5 5 0 017 0M5 12.8a10 10 0 014.2-2.4M19 12.8a10 10 0 00-3-1.9M2 9a15 15 0 014.5-2.8M22 9a15 15 0 00-11-3.9M12 20h.01'],
  liste: ['M8 6h12M8 12h12M8 18h12M4 6h.5M4 12h.5M4 18h.5'],
  loupe: ['M16 16l4.5 4.5'],
  maison: ['M4 11l8-7 8 7v9h-5v-6H9v6H4z'],
  ok: ['M5 12.5l4.5 4.5L19 7.5'],
  perso: ['M4 21c1-4 4-6 8-6s7 2 8 6'],
  plus: ['M12 5v14M5 12h14'],
  progressif: ['M3 20h6v-6h6V8h6V3', 'M19 3h4v4'],
  poubelle: ['M4 7h16M10 7V4h4v3M6 7l1 13h10l1-13M10 11v6M14 11v6'],
  retour: ['M15 5l-7 7 7 7'],
  suite: ['M9 5l7 7-7 7'],
} as const;
/** Pictos des types de séries (maquette v5) : dessinés sur 28 × 24. */
const LARGES: Partial<Record<IconName, true>> = { constant: true, degressif: true, progressif: true };
const CIRCLES: Partial<Record<IconName, [number, number, number]>> = { attente: [12, 12, 8], loupe: [11, 11, 6.5], perso: [12, 8, 4] };

export type IconName = keyof typeof PATHS;

/** Icône décorative : le texte ou l'aria-label du bouton porte le sens. */
export function Icon({ name }: { name: IconName }) {
  const circle = CIRCLES[name];
  return (
    <svg className="ico" viewBox={LARGES[name] ? '0 0 28 24' : '0 0 24 24'} aria-hidden="true" focusable="false">
      {circle && <circle cx={circle[0]} cy={circle[1]} r={circle[2]} />}
      {PATHS[name].map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}
