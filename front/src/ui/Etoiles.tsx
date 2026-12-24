/**
 * Quatre étoiles autour des chiffres dorés (maquette v5). Elles scintillent 3 fois puis restent,
 * en transform et opacity seulement ; immobiles en mouvement réduit. Décor : cachées aux lecteurs d'écran.
 */
export function Etoiles() {
  return (
    <span className="etoiles" aria-hidden="true">
      {[0, 1, 2, 3].map((i) => (
        <svg key={i} className="etoile" viewBox="0 0 24 24" focusable="false">
          <path d="M12 0c.8 6.4 3.6 9.6 12 12-8.4 2.4-11.2 5.6-12 12-.8-6.4-3.6-9.6-12-12 8.4-2.4 11.2-5.6 12-12z" />
        </svg>
      ))}
    </span>
  );
}

/** Marque dorée d'une série ou d'une séance : étoile pleine + « PR » ou « Objectif ». */
export function MarqueOr({ children, neuve }: { children: React.ReactNode; neuve?: boolean }) {
  return (
    <span className={neuve ? 'marque-or neuve' : 'marque-or'}>
      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.8l-5.2 2.8 1-5.8-4.3-4.1 5.9-.8z" />
      </svg>
      {children}
    </span>
  );
}
