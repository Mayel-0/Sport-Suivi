import { describe, expect, it } from 'vitest';
import { HttpError } from '../errors.js';
import { limitConcurrency } from './password.js';

const deferred = () => {
  let resolve!: () => void;
  const promise = new Promise<void>((r) => (resolve = r));
  return { promise, resolve };
};
const tick = () => new Promise((r) => setTimeout(r, 0));

describe('limitConcurrency (hachages argon2 simultanés)', () => {
  it('jamais plus de 2 à la fois ; les suivants passent dans l’ordre, un par place libérée', async () => {
    const limit = limitConcurrency(2, 10);
    let running = 0;
    let peak = 0;
    const started: number[] = [];
    const gates = [0, 1, 2, 3].map(deferred);
    const runs = gates.map((gate, i) =>
      limit(async () => {
        started.push(i);
        peak = Math.max(peak, ++running);
        await gate.promise;
        running--;
      }),
    );
    await tick();
    expect(started).toEqual([0, 1]);
    gates[0].resolve();
    await tick();
    expect(started).toEqual([0, 1, 2]);
    gates.forEach((g) => g.resolve());
    await Promise.all(runs);
    expect(started).toEqual([0, 1, 2, 3]);
    expect(peak).toBe(2);
  });

  it('file pleine : 503, et une tâche en échec libère sa place', async () => {
    const limit = limitConcurrency(1, 1);
    const gate = deferred();
    const first = limit(() => gate.promise);
    const second = limit(async () => 'ok');
    await expect(limit(async () => 'trop')).rejects.toMatchObject(new HttpError(503, 'Serveur occupé, réessaie dans un instant'));
    gate.resolve();
    await first;
    expect(await second).toBe('ok');
    await expect(limit(() => Promise.reject(new Error('échec')))).rejects.toThrow('échec');
    expect(await limit(async () => 'libre')).toBe('libre');
  });
});
