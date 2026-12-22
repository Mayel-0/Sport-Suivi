import { useEffect, useState } from 'react';

/** Heure courante, rafraîchie toutes les `everyMs` (durée de séance, « il y a N min »). */
export function useNow(everyMs: number): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), everyMs);
    return () => clearInterval(timer);
  }, [everyMs]);
  return now;
}
