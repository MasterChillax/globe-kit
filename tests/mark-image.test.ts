import { afterEach, expect, test, vi } from 'vitest';
import { groupImage } from '../src/mark-image';

afterEach(() => vi.unstubAllGlobals());

test('tells the browser that a picture is read back, so that it is not drawn on the graphics card', () => {
  const asked: unknown[] = [];
  const pen = new Proxy({}, { get: () => () => ({}), set: () => true });
  vi.stubGlobal('OffscreenCanvas', class { getContext(kind: string, options?: unknown) { asked.push([kind, options]); return pen; } });

  groupImage(3);

  expect(asked).toEqual([['2d', { willReadFrequently: true }]]);
});
