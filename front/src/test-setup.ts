import 'fake-indexeddb/auto';
import '@testing-library/jest-dom/vitest';
import { cleanup, configure } from '@testing-library/react';
import { afterEach } from 'vitest';
import { clearPack } from './offline/pack';
import { forgetLocalData } from './workout/sync';

afterEach(async () => {
  cleanup();
  localStorage.clear();
  await forgetLocalData();
  await clearPack();
});

// jsdom n'a pas de canvas : la trame décorative ne se dessine simplement pas.
HTMLCanvasElement.prototype.getContext = (() => null) as typeof HTMLCanvasElement.prototype.getContext;

// Écrans plus riches, tests lancés en parallèle : 1 s ne suffit plus toujours sous charge.
configure({ asyncUtilTimeout: 3000 });
