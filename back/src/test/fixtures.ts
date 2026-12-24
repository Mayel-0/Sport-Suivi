import request from 'supertest';
import { createSession } from '../auth/sessions.js';
import { createUser } from '../auth/users.js';
import type { SourceExercise } from '../catalog/import.js';
import type { Db } from '../db/client.js';
import { TEST_ORIGIN, type testApp } from './app.js';

/** Extrait de free-exercise-db (forme réelle du fichier source). */
export const SOURCE_SAMPLE: (SourceExercise & Record<string, unknown>)[] = [
  { id: 'Leg_Press', name: 'Leg Press', category: 'strength', equipment: 'machine', primaryMuscles: ['quadriceps'], secondaryMuscles: ['calves', 'glutes', 'hamstrings'], level: 'beginner', images: ['Leg_Press/0.jpg'] },
  { id: 'Butterfly', name: 'Butterfly', category: 'strength', equipment: 'machine', primaryMuscles: ['chest'], secondaryMuscles: ['shoulders'] },
  { id: 'Seated_Cable_Rows', name: 'Seated Cable Rows', category: 'strength', equipment: 'cable', primaryMuscles: ['middle back'], secondaryMuscles: ['biceps', 'lats', 'shoulders'] },
  { id: 'Pushups', name: 'Pushups', category: 'strength', equipment: 'body only', primaryMuscles: ['chest'], secondaryMuscles: ['shoulders', 'triceps'] },
  { id: 'Svend_Press', name: 'Svend Press', category: 'strength', equipment: 'other', primaryMuscles: ['chest'], secondaryMuscles: [] },
  { id: 'Chest_Stretch_on_Stability_Ball', name: 'Chest Stretch on Stability Ball', category: 'stretching', equipment: 'exercise ball', primaryMuscles: ['chest'], secondaryMuscles: [] },
];

export async function loggedInAs(db: Db, app: ReturnType<typeof testApp>, email: string) {
  const user = await createUser(db, email, 'un-mot-de-passe-solide');
  const { token } = await createSession(db, user.id);
  const cookie = `sid=${token}`;
  return {
    user,
    get: (path: string) => request(app).get(path).set('Cookie', cookie),
    post: (path: string, body: object) => request(app).post(path).set('Origin', TEST_ORIGIN).set('Cookie', cookie).send(body),
    patch: (path: string, body: object) => request(app).patch(path).set('Origin', TEST_ORIGIN).set('Cookie', cookie).send(body),
    put: (path: string, body: object) => request(app).put(path).set('Origin', TEST_ORIGIN).set('Cookie', cookie).send(body),
    delete: (path: string) => request(app).delete(path).set('Origin', TEST_ORIGIN).set('Cookie', cookie),
  };
}

/** Réponses de /bienvenue d'un compte qui n'a rien répondu (ticket 15). */
export const NO_PROFILE = { goal: null, intensity: null, level: null, heightCm: null } as const;
