import { useQuery } from '@tanstack/react-query';
import { apiGet, type Health } from './api';
import { useOnline } from './workout/useOnline';

/**
 * État du serveur (Profil). Hors connexion, c'est normal en salle : on le dit, sans alerte.
 * L'alerte est réservée au cas où le réseau est là et le serveur ne répond pas (ou sa base est en panne).
 */
export function HealthStatus() {
  const online = useOnline();
  const { data, isPending, isError } = useQuery({
    queryKey: ['health'],
    queryFn: () => apiGet<Health>('/health'),
    retry: false,
    enabled: online, // retour du réseau : la vérification repart
  });

  if (!online) return <p role="status">Serveur&nbsp;: hors connexion</p>;
  if (isPending) return <p role="status">Serveur&nbsp;: vérification…</p>;
  if (isError || data.status !== 'ok') return <p role="alert">Serveur injoignable pour le moment. Tes séances restent sur le téléphone.</p>;
  return <p role="status">Serveur&nbsp;: disponible</p>;
}
