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

/** Le serveur n'a pas répondu à temps (connexion ouverte mais muette) : « Le serveur ne répond pas ». */
export class DelaiDepasse extends ApiError {
  constructor() {
    super(504, 'Le serveur ne répond pas');
  }
}

/** Limite d'une lecture, et d'un envoi de la file : au-delà, la requête est coupée. */
export const DELAI_REQUETE_MS = 10_000;

/** fetch coupé au bout de DELAI_REQUETE_MS. Renvoie null si la coupure vient de cette limite. */
export async function fetchLimite(url: string, init: RequestInit = {}): Promise<Response | null> {
  const coupure = new AbortController();
  const minuteur = setTimeout(() => coupure.abort(), DELAI_REQUETE_MS);
  try {
    return await fetch(url, { ...init, signal: coupure.signal });
  } catch (err) {
    if (coupure.signal.aborted) return null;
    throw err;
  } finally {
    clearTimeout(minuteur);
  }
}

export const isUnauthorized = (err: unknown) => err instanceof ApiError && err.status === 401;

export async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  const lecture = (init?.method ?? 'GET') === 'GET';
  try {
    // Lectures seulement : une écriture coupée ne dirait pas si le serveur l'a faite.
    const options: RequestInit = { credentials: 'same-origin', ...init };
    const reponse = lecture ? await fetchLimite(`/api${path}`, options) : await fetch(`/api${path}`, options);
    if (!reponse) throw new DelaiDepasse();
    res = reponse;
  } catch (err) {
    if (err instanceof DelaiDepasse) throw err;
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

const withBody = (method: 'POST' | 'PATCH' | 'PUT' | 'DELETE', body?: unknown): RequestInit => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: body === undefined ? undefined : JSON.stringify(body),
});

export const apiPost = <T>(path: string, body?: unknown) => apiFetch<T>(path, withBody('POST', body));
export const apiPatch = <T>(path: string, body: unknown) => apiFetch<T>(path, withBody('PATCH', body));
export const apiPut = <T>(path: string, body: unknown) => apiFetch<T>(path, withBody('PUT', body));
export const apiDelete = <T>(path: string, body?: unknown) => apiFetch<T>(path, withBody('DELETE', body));

export interface Health {
  status: 'ok' | 'degraded';
  db: 'ok' | 'down';
}

export type Theme = 'system' | 'light' | 'dark';

export interface Me {
  id: string;
  email: string;
  theme: Theme;
  /** Heures de repos avant de reproposer un groupe (48 par défaut). */
  restHours: number;
  /** Réponses de /bienvenue (ticket 15), toutes facultatives. Absentes d'un compte en cache plus ancien. */
  goal?: Goal | null;
  intensity?: Intensity | null;
  level?: Level | null;
  heightCm?: number | null;
}

export type Goal = 'muscle' | 'strength' | 'fat_loss' | 'fitness';
export type Intensity = 'light' | 'normal' | 'hard';
export type Level = 'beginner' | 'intermediate' | 'advanced';
/** Réponses de /bienvenue que PATCH /api/me accepte. */
export type ProfileAnswers = Pick<Me, 'goal' | 'intensity' | 'level' | 'heightCm'>;

/** Une pesée datée (jour, AAAA-MM-JJ). */
export interface BodyWeight {
  id: string;
  measuredOn: string;
  weightKg: number;
}

/** Groupe musculaire. slug = code stable (chest, lats…) pour colorier le corps. */
export interface Muscle {
  slug: string;
  name: string;
}

export type ExerciseKind = 'weighted' | 'bodyweight';

/** Pictogrammes de Léa (back/src/catalog/pictos.ts) ; null = repli neutre. */
export type PictoId =
  | 'presse-pectorale'
  | 'ecarte'
  | 'tirage-vertical'
  | 'tirage-horizontal'
  | 'presse-cuisses'
  | 'leg-extension'
  | 'poulie-triceps'
  | 'curl'
  | 'dips'
  | 'developpe-couche'
  | 'developpe-epaules'
  | 'abdos';

export interface Exercise {
  id: number;
  name: string;
  originalName: string | null;
  equipment: string | null;
  equipmentName: string | null;
  kind: ExerciseKind;
  isCustom: boolean;
  primaryMuscles: Muscle[];
  secondaryMuscles: Muscle[];
  /** Faisceaux (épaule avant, dos en largeur…), seulement pour les exercices revus. */
  portions: { slug: string; name: string; role: 'primary' | 'secondary' }[];
  picto?: PictoId | null;
  /** Liste seulement : meilleure série de la dernière séance terminée sur cet exercice. */
  last?: SetValues | null;
}

export interface ExercisePage {
  items: Exercise[];
  total: number;
}

/** Une série : poids null pour un exercice au poids du corps. */
/** Type de séries choisi au début d'une machine ; facultatif (null = rien choisi). */
export type SetScheme = 'progressif' | 'constant' | 'degressif';

export interface SetValues {
  weightKg: number | null;
  reps: number;
}

/**
 * Série telle que faite : 1er palier (weightKg, reps), puis baisses sans repos (drop set).
 * Seul le 1er palier compte pour le PR, le 1RM et la dernière fois (R10 du guide).
 */
export interface DoneSet extends SetValues {
  drops?: SetValues[];
}

export interface BestSet extends SetValues {
  workoutId: string;
  date: string;
}

export interface WorkoutPerformance {
  workoutId: string;
  date: string;
  sets: DoneSet[];
  best: SetValues;
}

/** GET /api/exercises/:id/stats : séries validées hors échauffement des séances terminées. */
export interface ExerciseStats {
  last: WorkoutPerformance | null;
  pr: BestSet | null;
  e1rm: (BestSet & { valueKg: number }) | null;
  history: WorkoutPerformance[];
  /** Cran de la machine (plus petit écart entre deux charges saisies) ; absent des stats gardées avant. */
  stepKg?: number | null;
  /** Cran réglé sur la fiche (null = pas réglé) ; stepKg le reprend, sinon l'historique. */
  incrementKg?: number | null;
  /** Type de séries de la dernière fois sur la machine (null = rien choisi). */
  setScheme?: SetScheme | null;
  /** Muscles de la machine (codes) : le bilan les colore, même hors ligne. */
  muscles?: { primary: string[]; secondary: string[] };
}

/** GET /api/workouts : séances du compte, la plus récente d'abord. */
export interface WorkoutPage {
  items: {
    id: string;
    startedAt: string;
    finishedAt: string | null;
    note: string | null;
    exerciseCount: number;
    /** Groupe travaillé ; null si aucune série. */
    split: { slug: SplitSlug; name: string } | null;
    /** Un PR y a été battu. */
    hasPr: boolean;
  }[];
  total: number;
}

/** GET /api/workouts/:id */
export interface Workout {
  id: string;
  startedAt: string;
  finishedAt: string | null;
  note: string | null;
  exercises: {
    id: string;
    exerciseId: number;
    position: number;
    name: string;
    kind: ExerciseKind;
    setScheme?: SetScheme | null;
    sets: (DoneSet & { id: string; position: number; isWarmup: boolean; isValidated: boolean })[];
  }[];
}

/** Message d'erreur lisible pour un chargement raté. */
export const loadErrorText = (err: unknown) =>
  err instanceof NetworkError
    ? 'Pas de connexion réseau. Vérifie ta connexion puis réessaie.'
    : 'Le serveur ne répond pas. Réessaie dans un instant.';

export type SplitSlug = 'push' | 'pull' | 'legs' | 'shoulders_abs';

/** GET /api/workouts/suggestion : prochaine séance proposée et pourquoi. */
export interface Suggestion {
  /** choose : pas d'historique, l'utilisateur choisit son groupe. */
  status: 'choose' | 'suggested';
  split: { slug: SplitSlug; name: string; muscles: string[] } | null;
  reason: string;
  /** Tout a été travaillé il y a moins de restHours : la raison le dit. */
  allRecent: boolean;
  restHours: number;
  /** last : meilleure série de la dernière séance où l'exercice a été fait. */
  exercises: { id: number; name: string; kind: ExerciseKind; alreadyDone: boolean; last: SetValues | null; picto?: PictoId | null; /** Raison courte du choix. */ why?: string }[];
  splits: { slug: SplitSlug; name: string; lastWorkedAt: string | null }[];
}

/** GET /api/saved-workouts : Mes séances (favorites d'abord). */
export interface SavedExercise {
  exerciseId: number;
  name: string;
  kind: ExerciseKind;
  picto: PictoId | null;
  /** Meilleure série de la dernière séance terminée sur cette machine. */
  last: SetValues | null;
  /** Plus petit écart entre deux charges saisies sur cette machine (cran) ; null sans historique. */
  stepKg: number | null;
}
export interface SavedWorkout {
  id: string;
  name: string;
  isFavorite: boolean;
  createdAt: string;
  /** Dernière fois que cette séance a été faite ; null si jamais refaite. */
  lastDoneAt: string | null;
  exercises: SavedExercise[];
}
