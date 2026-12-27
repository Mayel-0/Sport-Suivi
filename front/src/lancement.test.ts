import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Module rechargé à chaque test : « déjà fini » est un état du module.
const charger = async () => {
  vi.resetModules();
  return import('./lancement');
};
const fin = (el: HTMLElement, animationName: string) => el.dispatchEvent(Object.assign(new Event('animationend', { bubbles: true }), { animationName }));
const poser = (opacite: string) => {
  const el = document.createElement('div');
  el.id = 'lancement';
  el.style.opacity = opacite;
  document.body.append(el);
  return el;
};

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  document.getElementById('lancement')?.remove();
});

describe('écran de lancement', () => {
  it('sort dès que l’écran est prêt ; seule la fin de la sortie le retire', async () => {
    const { finLancement } = await charger();
    const el = poser('1');
    finLancement();
    await vi.advanceTimersByTimeAsync(0);
    expect(el).toHaveClass('lancement--fin');
    fin(el, 'lc-pose'); // l'haltère finit de se poser au même instant
    expect(el.isConnected).toBe(true);
    fin(el, 'lc-part');
    expect(el.isConnected).toBe(false);
  });

  it('laisse finir l’arrivée du rideau, sans attendre la limite de 10 s', async () => {
    const { finLancement } = await charger();
    const el = poser('1');
    let poserHaltere: (v?: unknown) => void = () => {};
    const anim = (endTime: number, finished: Promise<unknown>) => ({ playState: 'running', effect: { getComputedTiming: () => ({ endTime }) }, finished });
    el.getAnimations = () => [anim(840, new Promise((r) => (poserHaltere = r))), anim(10_000, new Promise(() => {}))] as unknown as Animation[];
    finLancement();
    await vi.advanceTimersByTimeAsync(500);
    expect(el).not.toHaveClass('lancement--fin');
    poserHaltere();
    await vi.advanceTimersByTimeAsync(0);
    expect(el).toHaveClass('lancement--fin');
  });

  it('sans animationend (onglet en arrière-plan) : retiré quand même', async () => {
    const { finLancement, FILET_MS } = await charger();
    const el = poser('1');
    finLancement();
    await vi.advanceTimersByTimeAsync(FILET_MS);
    expect(el.isConnected).toBe(false);
  });

  it('aucun écran ne le signale : retiré à la limite de temps', async () => {
    const { surveillerLancement, LIMITE_MS, FILET_MS } = await charger();
    const el = poser('1');
    surveillerLancement();
    await vi.advanceTimersByTimeAsync(LIMITE_MS - 1);
    expect(el).not.toHaveClass('lancement--fin');
    await vi.advanceTimersByTimeAsync(1 + FILET_MS);
    expect(el.isConnected).toBe(false);
  });

  it('une erreur JavaScript avant le premier écran le retire', async () => {
    const { surveillerLancement, FILET_MS } = await charger();
    const el = poser('1');
    surveillerLancement();
    window.dispatchEvent(new Event('error'));
    await vi.advanceTimersByTimeAsync(FILET_MS);
    expect(el.isConnected).toBe(false);
  });
});
