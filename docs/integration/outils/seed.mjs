import { randomUUID } from 'node:crypto';
const API = 'http://localhost:3471/api';
const H = { 'Content-Type': 'application/json', Origin: 'http://localhost:5471' };
let cookie = '';
async function call(method, path, body) {
  const res = await fetch(API + path, { method, headers: { ...H, cookie }, body: body && JSON.stringify(body) });
  const set = res.headers.get('set-cookie');
  if (set) cookie = set.split(';')[0];
  if (!res.ok) throw new Error(`${method} ${path} ${res.status} ${await res.text()}`);
  return res.status === 204 ? null : res.json();
}
await call('POST', '/auth/login', { email: process.env.CAPTURES_EMAIL, password: process.env.CAPTURES_MDP });

const day = (d, h, m = 0) => new Date(2026, 11, d, h, m).toISOString();
async function workout(d, start, minutes, exercises) {
  const id = randomUUID();
  await call('POST', '/workouts', { id, startedAt: day(d, start) });
  for (const [exerciseId, sets] of exercises) {
    const weId = randomUUID();
    await call('POST', `/workouts/${id}/exercises`, { id: weId, exerciseId });
    for (const [weightKg, reps, isWarmup = false] of sets) await call('POST', `/workout-exercises/${weId}/sets`, { id: randomUUID(), weightKg, reps, isWarmup });
  }
  await call('PATCH', `/workouts/${id}`, { finishedAt: day(d, start, minutes) });
}
const x3 = (kg, reps) => [[kg, reps], [kg, reps], [kg, reps]];
await workout(4, 18, 50, [[399, [[55, 8], [55, 8], [52.5, 8]]], [97, x3(40, 12)], [701, x3(25, 12)]]);
await workout(9, 18, 55, [[729, x3(50, 10)], [370, x3(45, 10)], [481, x3(20, 10)]]);
await workout(12, 19, 45, [[363, x3(120, 10)], [124, x3(80, 15)]]);
await workout(16, 18, 58, [[399, [[65, 5], [60, 5]]], [97, [[45, 10], [45, 10]]], [185, [[null, 10], [null, 10], [null, 8]]], [701, x3(27.5, 10)]]);
await workout(19, 18, 52, [[399, [[30, 12, true], [60, 8], [60, 8], [60, 7]]], [97, x3(45, 12)], [701, x3(25, 12)], [202, x3(14, 12)]]);
await workout(21, 12, 40, [[402, x3(35, 10)]]);
console.log('séances créées');
