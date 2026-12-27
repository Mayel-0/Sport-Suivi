import { useNavigate } from 'react-router';

/** Retour à l'écran d'avant ; lien ouvert directement (rien avant dans l'app) : l'écran parent. */
export function useRetour(parent: string) {
  const navigate = useNavigate();
  return () => {
    const rang = (window.history.state as { idx?: number } | null)?.idx ?? 0;
    if (rang > 0) navigate(-1);
    else navigate(parent, { replace: true });
  };
}
