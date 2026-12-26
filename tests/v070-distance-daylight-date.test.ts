import { describe, expect, test, vi } from 'vitest';
import { expression, latest } from '@maplibre/maplibre-gl-style-spec';
import { keysFrom, loadRegistry, photoDateAt, photoDateCaption, photoDateUrl, photoLevel, pipePaint, PHOTO_DATE_UNKNOWN, recentCaption, recentLayer, resolveStack, shipOpacity, shipShareAt, citationsFrom, startPhotoDate, validateStyleMin, type PhotoDateMap } from '../src/index';
import { clearDark, darkFrom, darkSides, sunLatitude } from '../src/daylight';

const spec = latest as unknown as Record<string, Record<string, never>>;
function valueAt(name: 'line-width' | 'line-opacity' | 'icon-opacity', value: unknown, zoom: number, properties = {}): number {
  const compiled = expression.createPropertyExpression(value as never, spec[name === 'icon-opacity' ? 'paint_symbol' : 'paint_line']![name]!);
  if (compiled.result === 'error') throw new Error(JSON.stringify(compiled.value));
  return compiled.value.evaluate({ zoom } as never, { type: 'LineString', properties } as never) as number;
}

describe('pipes and ships by distance', () => {
  test.each([
    ['running', 1, 0.3, 0.22], ['running', 4, 0.6, 0.3025], ['running', 8, 2.5, 0.55],
    ['building', 1, 0.8, 0.6], ['planned', 8, 3, 0.95],
  ] as const)('a %s pipe at zoom %d', (stage, zoom, width, opacity) => {
    const { line } = pipePaint('gasPipe', stage);
    expect(valueAt('line-width', line['line-width'], zoom)).toBeCloseTo(width, 5);
    expect(valueAt('line-opacity', line['line-opacity'], zoom)).toBeCloseTo(opacity, 5);
  });
  test('the edge of a pipe stands out by the same little on each side, near and far', () => {
    for (const zoom of [1, 4, 8]) {
      const [running, planned] = [pipePaint('gasPipe', 'running'), pipePaint('gasPipe', 'planned')];
      expect(running.edge['line-width']).toBe(0.8);
      expect(valueAt('line-width', planned.edge['line-width'], zoom) - valueAt('line-width', planned.line['line-width'], zoom)).toBeCloseTo(1.6, 5);
    }
  });
  test('a sketch is fainter, and only a sketch', () => {
    const { line } = pipePaint('oilPipe', 'running', { schematic: 'schematic' });
    expect(valueAt('line-opacity', line['line-opacity'], 8, { schematic: true })).toBeCloseTo(0.22, 5);
    expect(valueAt('line-opacity', line['line-opacity'], 8, {})).toBeCloseTo(0.55, 5);
  });
  test('ships are faint from afar, except those that are kept', () => {
    const opacity = shipOpacity(0.9, ['==', ['get', 'kept'], true]);
    expect(valueAt('icon-opacity', opacity, 1)).toBeCloseTo(0.36, 5);
    expect(valueAt('icon-opacity', opacity, 1, { kept: true })).toBeCloseTo(0.9, 5);
    expect(valueAt('icon-opacity', opacity, 7)).toBeCloseTo(0.9, 5);
    expect([0, 2.5, 6, 12].map(shipShareAt)).toEqual([0.4, 0.4, 1, 1]);
  });
});

describe('the black of the low sun', () => {
  test('lies in the north in December, in the south in June, and nowhere on the map in March', () => {
    expect(sunLatitude('2026-12-22')).toBeCloseTo(-23.4, 0);
    expect(darkFrom('2026-12-23')).toEqual({ side: 'north', latitude: 56 });
    expect(darkFrom('2026-06-21')).toEqual({ side: 'south', latitude: 53 });
    expect(darkFrom('2026-03-21')).toBeNull();
  });
  test('is looked for only in tiles that reach that far', () => {
    expect([1, 2, 3, 7].map((y) => darkSides('2026-12-23', 3, y))).toEqual([['north'], ['north'], [], []]);
    expect([0, 6].map((y) => darkSides('2026-06-21', 3, y))).toEqual([[], ['south']]);
  });
  test('near the equinox comes from both poles', () => {
    expect([0, 4, 7].map((y) => darkSides('2026-03-21', 3, y))).toEqual([['north'], [], ['south']]);
    expect(darkSides('2026-03-21', 0, 0)).toEqual(['north', 'south']);
  });
  const column = (...levels: number[]) => new Uint8ClampedArray(levels.flatMap((v) => [v, v, v, 255]));
  const alphas = (rgba: Uint8ClampedArray) => [...rgba].filter((_, i) => i % 4 === 3);
  test('goes from the pole to the first row of the picture; a dark spot inside the picture stays', () => {
    const picture = [90, 80, 70, 0, 60, 60, 60, 60, 60, 60, 60, 0, 60];
    const softly = [0, 0, 51, 102, 153, 204, 255, 255, 255, 255, 255, 255, 255];
    const north = column(0, 9, 0, ...picture);
    clearDark(north, 1, 'north');
    expect(alphas(north)).toEqual([0, 0, 0, ...softly]);
    const south = column(...[...picture].reverse(), 0, 0);
    clearDark(south, 1, 'south');
    expect(alphas(south)).toEqual([...[...softly].reverse(), 0, 0]);
    const whole = column(40, 50, 60);
    clearDark(whole, 1, 'north');
    expect(alphas(whole)).toEqual([255, 255, 255]);
  });
  const registry = loadRegistry();
  const { recent } = resolveStack(registry, { app: 'web-app', usage: 'personal', exposure: 'public', platform: 'web', consents: [], keys: keysFrom({}) });
  test('the picture goes through the loader only where a page has one, and only the one that has black in it', () => {
    const [viirs, s30] = recent;
    const tiles = (imagery: typeof recent[number], hasDaylight?: boolean) => recentLayer({ imagery, date: '2026-12-23' }, 'muted', hasDaylight).source.tiles[0]!;
    expect(tiles(viirs!)).toMatch(/^https:/);
    expect(tiles(viirs!, true)).toMatch(/^std-daylight:\/\/gibs\.earthdata\.nasa\.gov\/.*\/2026-12-23\/.*\{z\}/);
    expect(tiles(s30!, true)).toMatch(/^https:/);
    const { source, layer } = recentLayer({ imagery: viirs!, date: '2026-12-23' }, 'muted', true);
    expect(validateStyleMin({ sources: { x: { ...source, maxzoom: 10 } }, layers: [{ ...layer, source: 'x' }] }, registry, { platform: 'web' }).map((v) => v.rule)).toContain('gibs-maxzoom');
  });
  test('the caption says where the picture ends', () => {
    const caption = (date: string) => recentCaption({ imagery: recent[0]!, date, cloudy: false }, 2);
    expect(caption('2026-12-23')).toContain('북위 56°쯤부터는 해가 낮아 사진 없음');
    expect(caption('2026-03-21')).not.toContain('사진 없음');
  });
});

describe('the day of the photo', () => {
  const PORT = { features: [
    { attributes: { SRC_DATE: 20251222, SRC_RES: 0.5, NICE_DESC: 'Vantor', MinMapLevel: 12, MaxMapLevel: 19 } },
    { attributes: { SRC_DATE: null, SRC_RES: 15, NICE_DESC: 'Earthstar Geographics', MinMapLevel: 0, MaxMapLevel: 11 } },
  ] };
  test('is that of the level drawn, and unknown where the photo has none', () => {
    const citations = citationsFrom(PORT);
    expect(photoDateCaption(photoDateAt(citations, 14))).toBe('위성 사진 촬영 2025-12-22 · Vantor');
    expect(photoDateCaption(photoDateAt(citations, 9))).toBe(PHOTO_DATE_UNKNOWN);
    expect(photoDateAt([], 14)).toBeNull();
    expect(() => citationsFrom({ error: { message: 'busy' } })).toThrow('busy');
    expect([10.4, 10.6, 13, 17, 22].map(photoLevel)).toEqual([11, 12, 14, 18, 18]);
  });
  test('a place across the date line is asked for on this side of it', () => {
    expect(new URL(photoDateUrl({ lng: 190, lat: 10 })).searchParams.get('geometry')).toBe('-170.0000,10.0000');
  });
  test('asks once for a place, after the map has come to rest, and not from afar', async () => {
    vi.useFakeTimers();
    const view = { lng: 128.8, lat: 35.08, zoom: 5 };
    let moved = (): void => undefined;
    const map: PhotoDateMap = { getCenter: () => view, getZoom: () => view.zoom, on: (_, f) => { moved = f; }, off: () => { moved = () => undefined; } };
    const request = vi.fn(async () => PORT);
    const said: string[] = [];
    const dates = startPhotoDate(map, { onChange: (c) => said.push(c), request });
    await vi.runAllTimersAsync();
    expect([request.mock.calls.length, said.at(-1)]).toEqual([0, PHOTO_DATE_UNKNOWN]);
    view.zoom = 14; moved(); view.lng = 128.801; moved();
    await vi.runAllTimersAsync();
    expect([request.mock.calls.length, said.at(-1)]).toEqual([1, '위성 사진 촬영 2025-12-22 · Vantor']);
    view.lng = 128.802; moved();
    await vi.runAllTimersAsync();
    // The same place after a turn of the globe.
    view.lng = 128.802 - 360; moved();
    await vi.runAllTimersAsync();
    expect(request).toHaveBeenCalledTimes(1);
    request.mockRejectedValueOnce(new Error('offline'));
    view.lng = 50; moved();
    await vi.runAllTimersAsync();
    expect(said.at(-1)).toBe(PHOTO_DATE_UNKNOWN);
    moved();
    await vi.runAllTimersAsync();
    expect([request.mock.calls.length, said.at(-1)]).toEqual([3, '위성 사진 촬영 2025-12-22 · Vantor']);
    dates.stop();
    vi.useRealTimers();
  });
});
