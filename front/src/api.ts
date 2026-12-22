/** Réponse d'erreur de l'API (4xx/5xx). */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    message = `Erreur API ${status}`,
  ) {
    super(message);
  }
}

/** Le serveur n'a pas pu être joint (coupure réseau, salle sans 4G…). */
export class NetworkError extends Error {
  constructor() {
    super('Pas de connexion réseau');
  }
}

export const isUnauthorized = (err: unknown) => err instanceof ApiError && err.status === 401;

async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, { credentials: 'same-origin', ...init });
  } catch {
    throw new NetworkError();
  }
  const body: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const message = (body as { error?: unknown } | null)?.error;
    throw new ApiError(res.status, typeof message === 'string' ? message : undefined);
  }
  return body as T;
}

export const apiGet = <T>(path: string) => apiFetch<T>(path);

const withBody = (method: 'POST' | 'PATCH', body?: unknown): RequestInit => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: body === undefined ? undefined : JSON.stringify(body),
});

export const apiPost = <T>(path: string, body?: unknown) => apiFetch<T>(path, withBody('POST', body));
export const apiPatch = <T>(path: string, body: unknown) => apiFetch<T>(path, withBody('PATCH', body));

export interface Health {
  status: 'ok' | 'degraded';
  db: 'ok' | 'down';
}

export type Theme = 'system' | 'light' | 'dark';

export interface Me {
  id: string;
  email: string;
  theme: Theme;
}

/** Groupe musculaire. slug = code stable (chest, lats…) pour colorier le corps. */
export interface Muscle {
  slug: string;
  name: string;
}

export interface Exercise {
  id: number;
  name: string;
  originalName: string | null;
  equipment: string | null;
  equipmentName: string | null;
  kind: 'weighted' | 'bodyweight';
  isCustom: boolean;
  primaryMuscles: Muscle[];
  secondaryMuscles: Muscle[];
}

export interface ExercisePage {
  items: Exercise[];
  total: number;
}

/** Message d'erreur lisible pour un chargement raté. */
export const loadErrorText = (err: unknown) =>
  err instanceof NetworkError
    ? 'Pas de connexion réseau. Vérifiez votre connexion puis réessayez.'
    : 'Le serveur ne répond pas. Réessayez dans un instant.';
