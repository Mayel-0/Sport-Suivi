import { useQuery } from '@tanstack/react-query';
import { apiGet, type Health } from './api';

export function HealthStatus() {
  const { data, isPending, isError } = useQuery({
    queryKey: ['health'],
    queryFn: () => apiGet<Health>('/health'),
    retry: false,
  });

  if (isPending) return <p role="status">Vérification de l'API…</p>;
  if (isError) return <p role="alert">API injoignable ou base hors service.</p>;
  return (
    <p role="status">
      API : {data.status} · base : {data.db}
    </p>
  );
}
