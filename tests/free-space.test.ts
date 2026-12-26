import { describe, expect, test } from 'vitest';
import { coveredBy, fitPlaces, freeCamera, freePadding, wholeGlobe, type CameraMap } from '../src/index';

const SIZES = [[1280, 720], [1600, 900], [1920, 1080], [2560, 1300]] as const;
/** Where the globe's rim lies on the screen, worked out from the camera alone, point by point. */
function rim(size: { width: number; height: number }, view: ReturnType<typeof wholeGlobe>, pitch: number, latitude = 0) {
  const f = 1.5 * size.height, t = (pitch * Math.PI) / 180, R = (512 * 2 ** view.zoom) / (2 * Math.PI * Math.cos((latitude * Math.PI) / 180));
  const { left, right, top, bottom } = view.padding, x0 = left + (size.width - left - right) / 2, y0 = top + (size.height - top - bottom) / 2;
  const C = [0, R * Math.sin(t), f + R * Math.cos(t)] as const; let box = { left: Infinity, right: -Infinity, top: Infinity, bottom: -Infinity };
  for (let a = 0; a < 180; a++) for (let b = 0; b < 360; b += 2) {
    const [u, v] = [(a * Math.PI) / 180, (b * Math.PI) / 180]; const n = [Math.sin(u) * Math.cos(v), Math.sin(u) * Math.sin(v), Math.cos(u)] as const;
    const p = [C[0] + R * n[0], C[1] + R * n[1], C[2] + R * n[2]] as const; if (n[0] * p[0] + n[1] * p[1] + n[2] * p[2] > 0) continue;
    const x = x0 + (f * p[0]) / p[2], y = y0 + (f * p[1]) / p[2]; box = { left: Math.min(box.left, x), right: Math.max(box.right, x), top: Math.min(box.top, y), bottom: Math.max(box.bottom, y) };
  }
  return box;
}

describe('the globe in the free part', () => {
  test.each(SIZES.flatMap(([width, height]) => [0, 45, 75].map((pitch) => [width, height, pitch] as const)))('%i x %i, tilted by %i: whole, in the middle, clear of both panels', (width, height, pitch) => {
    const covered = { left: 320, right: 360 };
    const box = rim({ width, height }, wholeGlobe({ width, height }, freePadding({ width, height }, covered), { pitch, latitude: 36 }), pitch, 36);
    expect(box.left).toBeGreaterThan(covered.left);
    expect(box.right).toBeLessThan(width - covered.right);
    expect(box.top).toBeGreaterThanOrEqual(0);
    expect(box.bottom).toBeLessThanOrEqual(height);
    expect(Math.abs((box.left + box.right) / 2 - (covered.left + (width - covered.left - covered.right) / 2))).toBeLessThan(2);
    expect(Math.abs((box.top + box.bottom) / 2 - height / 2)).toBeLessThan(3);
    expect(Math.max((box.right - box.left) / (width - 680), (box.bottom - box.top) / height)).toBeGreaterThan(0.85);
  });
  test('on a phone it stands over the sheet', () => {
    const size = { width: 390, height: 760 };
    const box = rim(size, wholeGlobe(size, freePadding(size, { bottom: 300 })), 0);
    expect(box.bottom).toBeLessThan(460);
    expect(box.left).toBeGreaterThanOrEqual(0);
  });
  test('panels that cover nearly everything leave the camera something to look at', () => {
    const { left, right } = freePadding({ width: 600, height: 800 }, { left: 400, right: 400 });
    expect(600 - left - right).toBeCloseTo(180, 5);
  });
});

describe('what panels cover', () => {
  const box = (left: number, top: number, width: number, height: number) => ({ left, top, right: left + width, bottom: top + height });
  const none = { top: 0, right: 0, bottom: 0, left: 0 };
  test('a list and a card on a wide map take its sides, wherever the map lies in the page', () => {
    expect(coveredBy(box(0, 0, 1600, 900), [box(0, 0, 320, 900), box(1240, 0, 360, 900)])).toEqual({ ...none, left: 320, right: 360 });
    expect(coveredBy(box(100, 50, 1600, 900), [box(100, 50, 320, 700)])).toEqual({ ...none, left: 320 });
  });
  test('a sheet across a phone takes the bottom', () => {
    expect(coveredBy(box(0, 0, 390, 760), [box(0, 460, 390, 300)])).toEqual({ ...none, bottom: 300 });
  });
  test('a list that reaches nearly to the bottom of a narrow map takes its side, not its whole height', () => {
    const covered = coveredBy(box(0, 0, 620, 700), [box(8, 8, 300, 660)]);
    expect(covered).toEqual({ ...none, left: 308 });
  });
  test.each([
    ['open on a wide map', 1400, 540, 300, 520, 'left'], ['folded on a wide map', 1400, 540, 180, 45, 'left'],
    ['open on a narrow map', 620, 475, 300, 462, 'left'], ['folded on a phone', 366, 470, 180, 45, 'top'],
  ] as const)('a list %s: the globe gets the bigger circle', (_, width, height, w, h, side) => {
    expect(coveredBy(box(0, 0, width, height), [box(0, 0, w, h)])).toEqual({ ...none, [side]: side === 'left' ? w : h });
  });
  test('one that would leave next to nothing on any side is let lie over the globe', () => {
    expect(coveredBy(box(0, 0, 400, 500), [box(10, 10, 370, 470)])).toEqual(none);
    expect(coveredBy(box(0, 0, 500, 900), [box(0, 0, 301, 750)])).toEqual(none);
    expect(coveredBy(box(0, 0, 500, 900), [box(0, 0, 300, 750)])).toEqual({ ...none, left: 300 });
  });
  test('a small button in a corner costs little, and a panel beside the map nothing', () => {
    const { left, right, top, bottom } = coveredBy(box(0, 0, 1600, 900), [box(1550, 10, 40, 40)]);
    expect(left + right + top + bottom).toBeLessThanOrEqual(50);
    expect(coveredBy(box(0, 0, 800, 600), [box(820, 0, 300, 600)])).toEqual(none);
  });
});

describe('a group of places', () => {
  const size = { width: 1600, height: 900 };
  const padding = freePadding(size, { left: 320, right: 360 });
  test('is nearer when it is small, and never nearer than asked', () => {
    const zoom = (box: [number, number, number, number]) => fitPlaces(size, padding, box).zoom;
    expect(zoom([124, 33, 132, 39])).toBeGreaterThan(zoom([100, 10, 140, 45]));
    expect(zoom([129.0, 35.0, 129.0, 35.0])).toBe(12);
  });
  test('needs more room when the map is tilted or turned', () => {
    const flat = fitPlaces(size, padding, [120, 30, 128, 32]).zoom;
    expect(fitPlaces(size, padding, [120, 30, 128, 32], { bearing: 90 }).zoom).toBeLessThan(flat);
    expect(fitPlaces(size, padding, [110, 30, 140, 34], { pitch: 60 }).zoom).toBeLessThan(fitPlaces(size, padding, [110, 30, 140, 34]).zoom);
  });
  /** The furthest any point of the box lies from the middle of the free part, on the globe, worked out from the camera alone. */
  const reach = ([west, south, east, north]: readonly [number, number, number, number], view: ReturnType<typeof fitPlaces>, pitch: number) => {
    const rad = Math.PI / 180, t = pitch * rad, f = 1.5 * size.height, l0 = view.center.lat * rad, R = (512 * 2 ** view.zoom) / (2 * Math.PI * Math.cos(l0));
    let [x, y] = [0, 0];
    for (let i = 0; i <= 20; i++) for (let j = 0; j <= 20; j++) {
      const [lon, lat] = [((east - west) * (i / 20 - 0.5)) * rad, (south + ((north - south) * j) / 20) * rad];
      const [e, n, up] = [Math.cos(lat) * Math.sin(lon), Math.cos(l0) * Math.sin(lat) - Math.sin(l0) * Math.cos(lat) * Math.cos(lon), Math.sin(l0) * Math.sin(lat) + Math.cos(l0) * Math.cos(lat) * Math.cos(lon) - 1];
      const depth = f + R * (n * Math.sin(t) - up * Math.cos(t)), middle = (padding.bottom - view.padding.bottom) / 2;
      [x, y] = [Math.max(x, Math.abs((f * R * e) / depth)), Math.max(y, Math.abs((-f * R * (n * Math.cos(t) + up * Math.sin(t))) / depth + middle))];
    }
    return { x, y };
  };
  test.each([
    [[120, 30, 128, 32], 0], [[120, 30, 128, 32], 60], [[100, 10, 140, 45], 0], [[100, 10, 140, 80], 0], [[60, -20, 180, 40], 60], [[-170, -60, 170, 60], 0], [[-170, -60, 170, 60], 75],
  ] as const)('%j tilted by %i lies in the free part, every point of it', (box, pitch) => {
    const { x, y } = reach(box, fitPlaces(size, padding, box, { pitch }), pitch);
    expect(x).toBeLessThanOrEqual((size.width - padding.left - padding.right) / 2 + 1);
    expect(y).toBeLessThanOrEqual((size.height - padding.top - padding.bottom) / 2 + 1);
  });
  test('at a pole there is a camera too', () => {
    expect(wholeGlobe(size, padding, { latitude: 90 }).zoom).toBeCloseTo(wholeGlobe(size, padding, { latitude: 85.051129 }).zoom, 5);
    expect(fitPlaces(size, padding, [-20, 75, 20, 90]).zoom).toBeGreaterThan(wholeGlobe(size, padding, { latitude: 82.5 }).zoom + 0.5);
  });
  test('over the date line stays together, and round the whole globe shows the whole globe', () => {
    expect(fitPlaces(size, padding, [170, -10, -170, 10])).toMatchObject({ center: { lng: -180, lat: 0 } });
    expect(fitPlaces(size, padding, [-170, -60, 170, 60]).zoom).toBeCloseTo(wholeGlobe(size, padding).zoom, 5);
  });
});

function fakeMap(width = 1600, height = 900) {
  const calls: { name: string; options: Record<string, unknown> }[] = []; const state = { zoom: 0, pitch: 0, center: { lng: 0, lat: 0 } }; let resized = () => {}; const box = { clientWidth: width, clientHeight: height };
  const take = (name: string) => (options: Record<string, unknown>) => { calls.push({ name, options }); if (typeof options.zoom === 'number') state.zoom = options.zoom; if (typeof options.pitch === 'number') state.pitch = options.pitch; if (options.center) state.center = options.center as typeof state.center; };
  const map: CameraMap = { getContainer: () => box, getCenter: () => state.center, getZoom: () => state.zoom, getPitch: () => state.pitch, getBearing: () => 0, easeTo: take('easeTo'), flyTo: take('flyTo'), on: (_, l) => { resized = l; }, off: () => { resized = () => {}; } };
  return { map, calls, state, box, resize: () => resized() };
}
const paddingOf = (call: { options: Record<string, unknown> } | undefined) => call?.options.padding as { left: number; right: number; bottom: number };

describe('the camera', () => {
  test('a panel that opens moves the whole globe and makes it fit', () => {
    const { map, calls } = fakeMap(1280, 900); const camera = freeCamera(map, { left: 320 });
    camera.home({ lng: 127, lat: 36 }); const before = calls.at(-1)!.options.zoom as number;
    camera.cover({ left: 320, right: 360 });
    expect(paddingOf(calls.at(-1)).right).toBe(376);
    expect(calls.at(-1)!.options.zoom).toBeLessThan(before);
    expect(calls.at(-1)!.options.duration).toBeGreaterThan(0);
  });
  test('a second change while the globe is still on its way there does not leave it half way', () => {
    const { map, calls, state } = fakeMap(1280, 900); let isEasing = false; const camera = freeCamera({ ...map, isEasing: () => isEasing });
    camera.home({ lng: 0, lat: 0 }); const start = state.zoom;
    camera.cover({ left: 320, right: 500 }); const first = state.zoom;
    [state.zoom, isEasing] = [start - 0.1 * (start - first), true]; camera.cover({ left: 320, right: 520 });
    expect(calls.at(-1)!.options.zoom).toBeLessThan(first);
    // On the way to a place it is not the whole globe that is wanted, and at rest the zoom of the reader counts.
    camera.go({ lng: 50, lat: 27 }, 9); state.zoom = 5; camera.cover({}); expect(calls.at(-1)!.options).not.toHaveProperty('zoom');
    camera.home({ lng: 0, lat: 0 }); [state.zoom, isEasing] = [5, false]; camera.cover({ left: 320 }); expect(calls.at(-1)!.options).not.toHaveProperty('zoom');
  });
  test('a map without a size is left alone, and what was asked of it is done when it has one', () => {
    const { map, calls, box, resize } = fakeMap(1280, 900); const camera = freeCamera(map);
    camera.home({ lng: 0, lat: 0 }); const whole = calls.at(-1)!.options.zoom;
    const count = calls.length; [box.clientWidth, box.clientHeight] = [0, 0]; resize(); camera.cover({ left: 320 }); expect(calls).toHaveLength(count);
    camera.cover({}); [box.clientWidth, box.clientHeight] = [1280, 900]; resize(); expect(calls.at(-1)!.options.zoom).toBe(whole);
    [box.clientWidth, box.clientHeight] = [0, 0]; camera.fit([120, 30, 130, 40]); camera.home({ lng: 7, lat: 0 }); expect(calls).toHaveLength(count + 1);
    [box.clientWidth, box.clientHeight] = [1280, 900]; resize(); expect(calls).toHaveLength(count + 2);
    expect(calls.at(-1)!.options).toMatchObject({ zoom: whole, center: { lng: 7, lat: 0 } });
  });
  test('close up a panel moves the map and leaves the zoom to the reader', () => {
    const { map, calls, state } = fakeMap(); const camera = freeCamera(map, { left: 320 });
    camera.home({ lng: 127, lat: 36 }); state.zoom = 9; camera.cover({});
    expect(calls.at(-1)!.options).not.toHaveProperty('zoom');
    expect(paddingOf(calls.at(-1)).left).toBe(16);
  });
  test('a place, a group and the start all use one free part, also after the window changed', () => {
    const { map, calls, box, resize } = fakeMap(); const camera = freeCamera(map, { left: 320 });
    camera.go({ lng: 50, lat: 27 }, 9); expect(paddingOf(calls.at(-1)).left).toBe(336);
    camera.fit([120, 30, 130, 40]); expect(paddingOf(calls.at(-1)).left).toBe(336); expect(calls.at(-1)!.options.center).toEqual({ lng: 125, lat: 35 });
    camera.home({ lng: 0, lat: 0 }); const wide = calls.at(-1)!.options.zoom as number;
    box.clientWidth = 800; resize(); expect(calls.at(-1)!.options.zoom).toBeLessThan(wide);
    camera.stop(); const count = calls.length; resize(); expect(calls).toHaveLength(count);
  });
});