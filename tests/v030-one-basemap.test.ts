import { validateStyleMin as specValidate } from '@maplibre/maplibre-gl-style-spec';
import { describe, expect, test } from 'vitest';
import {
  AUTO_FADE, applyBasemap, askPhotoKey, createBasemap, droppedNotes, keysFrom, koreaPhotoFits, loadRegistry, readableNames, PHOTO_FAILURES_TO_STOP, resolveStack, validateStyleMin, watchPhotos,
  type PhotoEvent,
  type BasemapChoice, type BasemapStyle, type LayerState,
} from '../src/index';

const registry = loadRegistry();
const stackWith = (keys: Record<string, string>) =>
  resolveStack(registry, { app: 'web-app', usage: 'personal', exposure: 'public', platform: 'web', consents: [], keys: keysFrom(keys) });
const both = stackWith({ ARCGIS_API_KEY: '{ARCGIS_API_KEY}', VWORLD_KEY: '{VWORLD_KEY}' });
const keyless = stackWith({});
const onlyKorea = stackWith({ VWORLD_KEY: '{VWORLD_KEY}' });

const base: BasemapStyle = {
  version: 8, glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
  sources: { omt: { type: 'vector', url: 'https://tiles.openfreemap.org/planet' } },
  layers: [
    { id: 'background', type: 'background' },
    { id: 'water', type: 'fill', source: 'omt', 'source-layer': 'water' },
    { id: 'water_name', type: 'symbol', source: 'omt', 'source-layer': 'water_name' },
    { id: 'building', type: 'fill', source: 'omt', 'source-layer': 'building', minzoom: 12 },
    { id: 'aeroway-area', type: 'fill', source: 'omt', 'source-layer': 'aeroway', minzoom: 4 },
    { id: 'highway', type: 'line', source: 'omt', 'source-layer': 'transportation', paint: { 'line-opacity': 0.9 } },
    { id: 'road_name', type: 'symbol', source: 'omt', 'source-layer': 'transportation_name' },
    { id: 'boundary', type: 'line', source: 'omt', 'source-layer': 'boundary' },
  ],
};
const find = (states: LayerState[], id: string) => states.find((s) => s.id === id);
const drawn = (states: LayerState[], id: string, zoom: number) => {
  const s = find(states, id);
  return Boolean(s && s.visibility === 'visible' && zoom >= s.minzoom && zoom < s.maxzoom);
};
const photos = ['std-overview', 'std-satellite', 'std-satellite-near', 'std-korea-satellite'];
const CHOICES: BasemapChoice[] = (['dark', 'satellite', 'auto', 'night', 'korea'] as const).flatMap((view) =>
  [{ view }, { view, korea: true }, { view, tone: 'muted' as const }, { view, autoFade: [10.6, 11.2] as const }, { view, photoStopped: true }, { view, korea: true, photoStopped: true }, { view, recent: { layerMinzoom: 11, layerMaxzoom: 14 } }, { view, recent: { layerMinzoom: 0, layerMaxzoom: 11 } }]);

describe('the three views', () => {
  test('auto is the whole photo from the first zoom on, exactly as satellite is', () => {
    const basemap = createBasemap(base, both);
    expect(basemap.photoZooms({ view: 'auto' })).toEqual([[0, 24]]);
    expect(basemap.states({ view: 'auto' })).toEqual(basemap.states({ view: 'satellite' }));
    expect(AUTO_FADE[0]).toBe(0);
  });
  test('auto is the dark map while no photo comes, where satellite has Blue Marble', () => {
    const s = createBasemap(base, both).states({ view: 'auto', photoStopped: true });
    for (const z of [1, 6, 14]) for (const id of photos) expect(drawn(s, id, z)).toBe(false);
    expect(drawn(s, 'aeroway-area', 12)).toBe(true);
    expect(drawn(createBasemap(base, both).states({ view: 'satellite', photoStopped: true }), 'std-overview', 3)).toBe(true);
  });
  test('an app that wants the dark map from afar asks for no photo tile there', () => {
    const s = createBasemap(base, both).states({ view: 'auto', autoFade: [10.6, 11.2] });
    for (const z of [2, 6, 10.5]) for (const id of photos) expect(drawn(s, id, z)).toBe(false);
    expect(drawn(s, 'std-satellite-near', 14)).toBe(true);
    expect([drawn(s, 'aeroway-area', 10.5), drawn(s, 'aeroway-area', 10.6)]).toEqual([true, false]);
  });
  test('satellite with a key never mixes in Blue Marble; without one Blue Marble stands alone to z9', () => {
    expect(drawn(createBasemap(base, both).states({ view: 'satellite' }), 'std-overview', 3)).toBe(false);
    const s = createBasemap(base, keyless).states({ view: 'satellite' });
    expect(drawn(s, 'std-overview', 8.9)).toBe(true);
    expect(drawn(s, 'std-overview', 9)).toBe(false);
    expect(drawn(s, 'building', 14)).toBe(true);
  });
  test('auto without any key stays the dark map at every zoom and says why', () => {
    const basemap = createBasemap(base, keyless);
    expect(basemap.photoZooms({ view: 'auto' })).toEqual([]);
    expect(drawn(basemap.states({ view: 'auto' }), 'building', 16)).toBe(true);
    expect(droppedNotes(keyless)).toContain('위성 사진: 키 없음');
    expect(droppedNotes(both)).toEqual([]);
  });
  test('dark draws no imagery at all', () => {
    const s = createBasemap(base, both).states({ view: 'dark' });
    for (const id of [...photos, 'std-night']) expect(find(s, id)?.visibility).toBe('none');
  });
});

describe('when the automatic view turns to photos', () => {
  const FADES = [[10.6, 11.2], [11.5, 12.5], [10, 11], [9, 10], [10.8, 13]] as const;
  const opacity = (s: LayerState[], id: string, zoom: number): number => {
    const layer = find(s, id)!; if (zoom < layer.minzoom) return 0;
    const stops = (layer.paint['raster-opacity'] as unknown[]).slice(3) as number[];
    for (let i = 0; i < stops.length; i += 2) if (zoom < stops[i]!) return i === 0 ? stops[1]! : stops[i - 1]! + ((stops[i + 1]! - stops[i - 1]!) * (zoom - stops[i - 2]!)) / (stops[i]! - stops[i - 2]!);
    return stops.at(-1)!;
  };
  test.each(FADES.map((autoFade) => ({ autoFade })))('at $autoFade: whole at its end, without a jump, and the near photo never ahead of the far one', ({ autoFade }) => {
    const [from, to] = autoFade; const s = createBasemap(base, both).states({ view: 'auto', autoFade });
    let before = 0;
    for (let z = from - 1; z < 14; z += 0.02) {
      const [far, near] = [opacity(s, 'std-satellite', z), opacity(s, 'std-satellite-near', z)]; const seen = 1 - (1 - far) * (1 - near);
      expect(near).toBeLessThanOrEqual(far + 1e-9); expect(Math.abs(seen - before)).toBeLessThan(0.1); before = seen;
      if (z < from) expect(seen).toBe(0); if (z >= to) expect(far).toBeCloseTo(1, 9);
    }
  });
  test('roads, shade, names and fills follow the same zoom', () => {
    const basemap = createBasemap(base, both); const choice = { view: 'auto', autoFade: [10.6, 11.2] } as const; const s = basemap.states(choice);
    expect(basemap.photoZooms(choice)).toEqual([[10.6, 24]]);
    expect(find(s, 'highway')?.paint).toEqual({ 'line-opacity': ['step', ['zoom'], 0.9, 10.6, 0.35] });
    expect(basemap.overPhoto(choice, { map: 'a', photo: 'b' })).toEqual(['step', ['zoom'], 'a', 10.6, 'b']);
    for (const id of ['aeroway-area', 'std-hillshade', 'std-relief-water-water']) expect([drawn(s, id, 10.5), drawn(s, id, 10.6)], id).toEqual([true, false]);
  });
  test('an app that gives none gets the near photo at the seam, and one that gives a wrong pair is told', () => {
    const basemap = createBasemap(base, both);
    expect(find(basemap.states({ view: 'auto' }), 'std-satellite-near')?.paint['raster-opacity']).toEqual(['interpolate', ['linear'], ['zoom'], 10.6, 0, 11.2, 1]);
    expect(() => basemap.states({ view: 'auto', autoFade: [12, 12] })).toThrow(/autoFade/);
  });
});

describe('photo seams', () => {
  test('each Esri product has its own source, so a tile still loading is never filled with the other one', () => {
    const { sources } = createBasemap(base, both).style({ view: 'satellite' }) as { sources: Record<string, { minzoom?: number; maxzoom?: number }> };
    expect(sources['arcgis-world-imagery']!.maxzoom).toBe(10);
    expect(sources['arcgis-world-imagery-near']!.minzoom).toBe(11);
  });
  test('the Korean photo is off unless asked, and over Esri starts only where it is one product', () => {
    const basemap = createBasemap(base, both);
    expect(find(basemap.states({ view: 'satellite' }), 'std-korea-satellite')?.visibility).toBe('none');
    const s = basemap.states({ view: 'satellite', korea: true });
    expect(drawn(s, 'std-korea-satellite', 14.9)).toBe(false);
    expect(drawn(s, 'std-korea-satellite', 15)).toBe(true);
    expect(drawn(createBasemap(base, onlyKorea).states({ view: 'satellite', korea: true }), 'std-korea-satellite', 11)).toBe(true);
  });
  test('the Korean photo is drawn as served: its terms forbid changing content', () => {
    const { paint } = find(createBasemap(base, both).states({ view: 'auto', korea: true }), 'std-korea-satellite')!;
    expect(Object.keys(paint)).toEqual(['raster-opacity']);
    expect((paint['raster-opacity'] as unknown[]).at(-1)).toBe(1);
  });
  test('a view across the edge of the Korean photo does not fit', () => {
    expect(koreaPhotoFits(both, { west: 128.9, south: 35.0, east: 129.1, north: 35.2 })).toBe(true);
    expect(koreaPhotoFits(both, { west: 131, south: 35, east: 133, north: 36 })).toBe(false);
    expect(koreaPhotoFits(keyless, { west: 128.9, south: 35.0, east: 129.1, north: 35.2 })).toBe(false);
  });
});

describe('the Korean view', () => {
  test('is the satellite view with the Korean photo from where that is one product, softly over Esri', () => {
    const s = createBasemap(base, both).states({ view: 'korea' });
    expect([drawn(s, 'std-korea-satellite', 10.9), drawn(s, 'std-korea-satellite', 11)]).toEqual([false, true]);
    expect(drawn(s, 'std-satellite', 5) && drawn(s, 'std-satellite-near', 14)).toBe(true);
    expect((find(s, 'std-korea-satellite')!.paint['raster-opacity'] as unknown[]).slice(3)).toEqual([11, 0, 11.4, 1]);
  });
  test('without Esri stands on Blue Marble and the dark map, as the satellite view does', () => {
    const s = createBasemap(base, onlyKorea).states({ view: 'korea' });
    expect([drawn(s, 'std-overview', 6), drawn(s, 'aeroway-area', 10.9), drawn(s, 'building', 10.9), drawn(s, 'std-korea-satellite', 14)]).toEqual([true, true, false, true]);
  });
});

describe('what the vector map gives up', () => {
  test.each(CHOICES)('no opaque fill and no 3D building stands on a photo: %o', (choice) => {
    for (const stack of [both, keyless, onlyKorea]) {
      const basemap = createBasemap(base, stack);
      const s = basemap.states(choice);
      for (let z = 0; z < 22; z += 0.25) {
        const isPhoto = basemap.photoZooms(choice).some(([from, to]) => z >= from && z < to);
        for (const [id, minzoom] of [['building', 12], ['aeroway-area', 4], ['std-buildings-3d', 14], ['std-hillshade', 0], ['std-relief-water-water', 0]] as const) {
          if (isPhoto) expect(drawn(s, id, z), `${id} at z${z}`).toBe(false);
          // Past a daily picture in the middle of the zooms a layer does not come back: it holds one range.
          else if (!choice.recent) expect(drawn(s, id, z), `${id} at z${z}`).toBe(z >= minzoom);
        }
      }
    }
  });
  test('the edge under a road goes on a photo: with the road on it the two would be a dark stripe again', () => {
    const edged = createBasemap({ ...base, layers: base.layers.flatMap((l) => (l.id === 'highway' ? [{ ...l, id: 'highway_casing' }, l] : [l])) }, both);
    expect(find(edged.states({ view: 'satellite' }), 'highway_casing')?.paint).toEqual({ 'line-opacity': 0 });
    expect(find(edged.states({ view: 'auto', autoFade: [10.6, 11.2] }), 'highway_casing')?.paint).toEqual({ 'line-opacity': ['step', ['zoom'], 0.9, 10.6, 0] });
    expect(find(edged.states({ view: 'dark' }), 'highway_casing')?.paint).toEqual({ 'line-opacity': 0.9 });
  });
  test('roads stay as a faint guide on a photo and come back whole on the dark map', () => {
    const basemap = createBasemap(base, both);
    expect(find(basemap.states({ view: 'satellite' }), 'highway')?.paint).toEqual({ 'line-opacity': 0.35 });
    expect(find(basemap.states({ view: 'auto' }), 'highway')?.paint).toEqual({ 'line-opacity': 0.35 });
    expect(find(basemap.states({ view: 'dark' }), 'highway')?.paint).toEqual({ 'line-opacity': 0.9 });
    expect(find(basemap.states({ view: 'satellite' }), 'boundary')).toBeUndefined();
  });
  test('under a daily picture the roads are faint to its last zoom, and whole again after it on the dark map', () => {
    const basemap = createBasemap(base, both);
    const roads = (choice: BasemapChoice) => find(basemap.states(choice), 'highway')?.paint;
    expect(roads({ view: 'dark', recent: { layerMinzoom: 11, layerMaxzoom: 14 } })).toEqual({ 'line-opacity': ['step', ['zoom'], 0.9, 11, 0.35, 14, 0.9] });
    expect(roads({ view: 'auto', recent: { layerMinzoom: 11, layerMaxzoom: 14 } })).toEqual({ 'line-opacity': 0.35 });
  });
  test('an app can give its own names another colour just where a photo is', () => {
    const basemap = createBasemap(base, both);
    const colours = { map: '#9ab', photo: '#fff' };
    expect(basemap.overPhoto({ view: 'dark' }, colours)).toBe('#9ab');
    expect(basemap.overPhoto({ view: 'satellite' }, colours)).toBe('#fff');
    expect(basemap.overPhoto({ view: 'auto' }, colours)).toBe('#fff');
    expect(basemap.overPhoto({ view: 'auto', photoStopped: true }, colours)).toBe('#9ab');
  });
  test('a layer the app hid stays hidden in every view', () => {
    const hidden = { ...base, layers: base.layers.map((l) => (l.id === 'building' || l.id === 'highway' ? { ...l, layout: { visibility: 'none' } } : l)) };
    const s = createBasemap(hidden, both).states({ view: 'dark' });
    expect(find(s, 'building')?.visibility).toBe('none');
    expect(find(s, 'highway')?.visibility).toBe('none');
  });
  test('3D buildings stand above the roads and under the names after them', () => {
    const ids = createBasemap(base, both).style({ view: 'dark' }).layers.map((l) => l.id);
    expect(ids.indexOf('std-buildings-3d')).toBe(ids.indexOf('highway') + 1);
    expect(ids.indexOf('std-night')).toBe(ids.indexOf('water_name') - 1);
  });
});

describe('terrain shade on the sea', () => {
  test('the map\'s own water lies right over the shade, in the app\'s colour and with its filter, under every photo', () => {
    const water = { ...base.layers[1]!, filter: ['!=', ['get', 'brunnel'], 'tunnel'], paint: { 'fill-color': '#0b1220' } };
    const { layers } = createBasemap({ ...base, layers: base.layers.map((l) => (l.id === 'water' ? water : l)) }, both).style({ view: 'dark' });
    const at = layers.findIndex((l) => l.id === 'std-hillshade');
    expect(layers[at + 1]).toMatchObject({ ...water, id: 'std-relief-water-water' });
    expect(layers[at + 2]!.id).toBe('std-overview');
  });
  test('without the shade the water is drawn once', () => {
    const ids = createBasemap(base, both, { relief: false }).style({ view: 'dark' }).layers.map((l) => l.id);
    expect(ids.filter((id) => id.includes('relief') || id === 'std-hillshade')).toEqual([]);
  });
});

describe('asking Esri about the key', () => {
  const answer = (status: number, body: unknown) => async () => ({ ok: status < 400, status, json: async () => body });
  test.each([
    ['accepted', answer(200, { version: 8 })],
    ['refused', answer(401, { error: { code: 498 } })],
    ['refused', answer(200, { error: { code: 498 } })],
    ['refused', answer(403, {})],
    ['unreachable', answer(503, {})],
    ['unreachable', async () => { throw new TypeError('offline'); }],
  ] as const)('%s', async (expected, request) => {
    expect(await askPhotoKey('k', request)).toBe(expected);
  });
  test('asks the style service, which checks the key, and not the tiles, which do not', async () => {
    let asked = '';
    await askPhotoKey('a+b', async (url) => { asked = url; return answer(200, {})(); });
    expect(asked).toMatch(/^https:\/\/basemapstyles-api\.arcgis\.com\/.*\?token=a%2Bb$/);
  });
});

describe('Esri stops answering', () => {
  const listen = () => {
    const listeners: Record<string, ((e: PhotoEvent) => void)[]> = { error: [], sourcedata: [] };
    let stops = 0;
    const detach = watchPhotos({
      on: (type, l) => { listeners[type]!.push(l); },
      off: (type, l) => { listeners[type] = listeners[type]!.filter((x) => x !== l); },
    }, () => { stops += 1; });
    const send = (type: string, event: PhotoEvent, times = 1) => { for (let i = 0; i < times; i += 1) for (const l of [...listeners[type]!]) l(event); };
    return { send, detach, stops: () => stops };
  };
  const near: PhotoEvent = { sourceId: 'arcgis-world-imagery-near' };
  test('stops once after failures in a row, of either band', () => {
    const w = listen();
    w.send('error', near, PHOTO_FAILURES_TO_STOP - 1);
    expect(w.stops()).toBe(0);
    w.send('error', { sourceId: 'arcgis-world-imagery' }, 5);
    expect(w.stops()).toBe(1);
  });
  test('a photo in between, another source, or a detached map does not stop it', () => {
    const w = listen();
    w.send('error', near, PHOTO_FAILURES_TO_STOP - 1);
    w.send('sourcedata', { ...near, tile: {} });
    w.send('error', near, PHOTO_FAILURES_TO_STOP - 1);
    w.send('error', { sourceId: 'gibs-black-marble' }, 50);
    w.send('error', {}, 50);
    expect(w.stops()).toBe(0);
    w.detach();
    w.send('error', near, 50);
    expect(w.stops()).toBe(0);
  });
  test('the map then looks as it does without a key', () => {
    for (const view of ['dark', 'satellite', 'auto', 'night'] as const) {
      const stopped = createBasemap(base, both).states({ view, photoStopped: true });
      const without = createBasemap(base, keyless).states({ view });
      for (const s of without) expect(find(stopped, s.id)).toEqual(s);
      for (const id of ['std-satellite', 'std-satellite-near']) expect(find(stopped, id)?.visibility).toBe('none');
    }
  });
});

test('the style names are white; icons and lines keep their paint', () => {
  const named = readableNames({ layers: [{ type: 'symbol', layout: { 'text-field': 'x' }, paint: { 'icon-opacity': 0.7, 'text-color': '#000' } }, { type: 'symbol', paint: { 'icon-opacity': 0.5 } }, { type: 'line' }] });
  expect(named.layers[0]!.paint).toMatchObject({ 'text-color': '#ffffff', 'icon-opacity': 0.7 });
  expect(named.layers.slice(1)).toEqual([{ type: 'symbol', paint: { 'icon-opacity': 0.5 } }, { type: 'line' }]);
});

describe('style and live switch', () => {
  test.each(CHOICES)('the style is valid MapLibre and passes the kit lint: %o', (choice) => {
    for (const stack of [both, keyless, onlyKorea]) {
      const style = createBasemap(base, stack).style(choice);
      expect(specValidate(style as never).map((e) => e.message)).toEqual([]);
      expect(validateStyleMin(style as never, registry, { platform: 'web', app: 'web-app' })).toEqual([]);
    }
  });
  test('switching a live map ends in the same layers as opening in that view', () => {
    const basemap = createBasemap(base, both);
    for (const before of CHOICES) for (const after of CHOICES) {
      const live = structuredClone(basemap.style(before)).layers;
      const layer = (id: string) => live.find((l) => l.id === id)!;
      applyBasemap({
        setLayoutProperty: (id, name, value) => { layer(id).layout = { ...layer(id).layout, [name]: value }; },
        setPaintProperty: (id, name, value) => { layer(id).paint = { ...layer(id).paint, [name]: value }; },
        setLayerZoomRange: (id, minzoom, maxzoom) => { Object.assign(layer(id), { minzoom, maxzoom }); },
      }, basemap.states(after));
      expect(live).toEqual(basemap.style(after).layers);
    }
  });
});
