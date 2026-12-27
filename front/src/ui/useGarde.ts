import { useState } from 'react';

/**
 * Vrai pendant `ms` après l'arrivée de l'écran : deux écrans qui se suivent ont leur bouton au même
 * endroit, le second appui d'un double appui ne doit pas toucher celui qui vient d'arriver.
 */
export function useGarde(ms: number): () => boolean {
  const [arrivee] = useState(() => Date.now());
  return () => Date.now() - arrivee < ms;
}
