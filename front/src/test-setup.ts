import 'fake-indexeddb/auto';
import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';
import { forgetLocalData } from './workout/sync';

afterEach(async () => {
  cleanup();
  localStorage.clear();
  await forgetLocalData();
});

// jsdom n'a pas de canvas : la trame décorative ne se dessine simplement pas.
HTMLCanvasElement.prototype.getContext = (() => null) as typeof HTMLCanvasElement.prototype.getContext;
