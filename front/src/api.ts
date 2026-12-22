export class ApiError extends Error {
  constructor(readonly status: number) {
    super(`Erreur API ${status}`);
  }
}

export async function apiGet<T>(path: string): Promise<T> {
  const res = await fetch(`/api${path}`, { credentials: 'same-origin' });
  const body: unknown = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(res.status);
  return body as T;
}

export interface Health {
  status: 'ok' | 'degraded';
  db: 'ok' | 'down';
}
