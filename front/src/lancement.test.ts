import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Module rechargé à chaque test : « déjà fini » est un état du module.
const charger = async () => {
  vi.resetModules();
  return import('./lancement');
};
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
  it('encore transparent (app prête en moins de 200 ms) : retiré tout de suite, sans fondu', async () => {
    const { finLancement } = await charger();
    const el = poser('0');
    finLancement();
    expect(el.isConnected).toBe(false);
  });

  it('visible : fondu de sortie, retiré à la fin de l’animation', async () => {
    const { finLancement } = await charger();
    const el = poser('1');
    finLancement();
    expect(el).toHaveClass('lancement--fin');
    expect(el.isConnected).toBe(true);
    el.dispatchEvent(new Event('animationend'));
    expect(el.isConnected).toBe(false);
  });

  it('sans animationend (onglet en arrière-plan) : retiré quand même après 250 ms', async () => {
    const { finLancement } = await charger();
    const el = poser('1');
    finLancement();
    vi.advanceTimersByTime(250);
    expect(el.isConnected).toBe(false);
  });

  it('aucun écran ne le signale : retiré à la limite de temps', async () => {
    const { surveillerLancement, LIMITE_MS } = await charger();
    const el = poser('1');
    surveillerLancement();
    vi.advanceTimersByTime(LIMITE_MS - 1);
    expect(el).not.toHaveClass('lancement--fin');
    vi.advanceTimersByTime(1 + 250);
    expect(el.isConnected).toBe(false);
  });

  it('une erreur JavaScript avant le premier écran le retire', async () => {
    const { surveillerLancement } = await charger();
    const el = poser('1');
    surveillerLancement();
    window.dispatchEvent(new Event('error'));
    vi.advanceTimersByTime(250);
    expect(el.isConnected).toBe(false);
  });
});
