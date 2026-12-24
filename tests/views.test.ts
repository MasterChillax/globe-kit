import { describe, expect, test } from 'vitest';
import { createBasemap, FIRST_VIEW, keysFrom, loadRegistry, nearPicturesFrom, RECENT_LAYER, resolveStack, startRecent, VIEWS, type RecentMap, type RecentPorts, type RecentState } from '../src/index';

const stack = resolveStack(loadRegistry(), { app: 'app-a', usage: 'personal', exposure: 'public', platform: 'web', consents: [], keys: keysFrom({}) });
const dates = '<Domains><DimensionDomain><Domain>2026-12-10/2026-12-24/P1D</Domain></DimensionDomain></Domains>';
const ground = new Array(64).fill([60, 80, 50, 255]).flat();

function fakeMap(zoom: number) {
  const at = { lng: 129, lat: 35, zoom }; const layers = [{ id: 'water', type: 'fill' }, { id: 'names', type: 'symbol' }]; const sources = new Map<string, { tiles: string[] }>(); let moved = () => {}; let isGone = false;
  const map: RecentMap = {
    getCenter: () => at, getZoom: () => at.zoom, getStyle: () => (isGone ? undefined : { layers }), getLayer: (id) => layers.find((l) => l.id === id), getSource: (id) => sources.get(id),
    addSource: (id, source) => { sources.set(id, source); }, addLayer: (layer, before) => { layers.splice(layers.findIndex((l) => l.id === before), 0, layer); },
    removeLayer: (id) => { layers.splice(layers.findIndex((l) => l.id === id), 1); }, removeSource: (id) => { sources.delete(id); }, on: (_, l) => { moved = l; }, off: () => { moved = () => {}; },
  };
  return { map, layers, sources, move: (to: Partial<typeof at>) => { Object.assign(at, to); moved(); }, close: () => { isGone = true; } };
}
const settled = () => new Promise((done) => setTimeout(done, 5));
function start(zoom: number, ports: RecentPorts = { text: async () => dates, pixels: async () => ground }) {
  const fake = fakeMap(zoom); const states: RecentState[] = []; const recent = startRecent(fake.map, stack.recent, { onChange: (s) => states.push(s), ports, today: () => '2026-12-24' });
  return { ...fake, states, recent, last: () => states.at(-1)! };
}

describe('the views', () => {
  test('have one order, start with the automatic one, and are all of the views a basemap can draw', () => {
    expect(VIEWS.map((v) => v.id)).toEqual(['auto', 'satellite', 'dark', 'night']);
    expect(VIEWS[0].id).toBe(FIRST_VIEW);
    const basemap = createBasemap({ version: 8, sources: {}, layers: [] }, stack);
    for (const { id } of VIEWS) expect(() => basemap.states({ view: id })).not.toThrow();
  });
});

describe('the daily pictures over the ground', () => {
  test('close up come from the 30 m satellites, under the names, with their day', async () => {
    const { layers, sources, last, states } = start(12); expect(states[0]!.status).toBe('looking'); await settled();
    expect(last()).toMatchObject({ status: 'drawn', drawn: { layerMinzoom: nearPicturesFrom(stack.recent) } });
    expect(last().caption).toMatch(/촬영 2026-12-\d\d/);
    expect(layers.map((l) => l.id)).toEqual(['water', RECENT_LAYER, 'names']);
    expect(sources.get(RECENT_LAYER)!.tiles[0]).toContain('HLS');
  });
  test('change to the whole Earth of a day just where the registry says', async () => {
    const from = nearPicturesFrom(stack.recent); const { move, sources, last } = start(from); await settled(); expect(sources.get(RECENT_LAYER)!.tiles[0]).toContain('HLS');
    move({ zoom: from - 0.1 }); await settled(); expect(sources.get(RECENT_LAYER)!.tiles[0]).toContain('VIIRS'); expect(last().status).toBe('drawn');
  });
  test('say so when the map is nearer than they reach, and ask nothing anew', async () => {
    let asks = 0; const { move, last } = start(12, { text: async () => { asks += 1; return dates; }, pixels: async () => ground }); await settled(); const before = asks;
    move({ zoom: 15 }); await settled(); expect(last().caption).toContain('더 멀어지면 보입니다'); expect(asks).toBe(before);
  });
  test('tell apart: none here, and not read; the second is asked again', async () => {
    const none = start(12, { text: async () => dates, pixels: async () => new Array(256).fill(0) }); await settled(); expect(none.last()).toMatchObject({ status: 'none', drawn: null });
    let isDown = true; const lost = start(12, { text: async () => { if (isDown) throw new Error('offline'); return dates; }, pixels: async () => ground }); await settled(); expect(lost.last()).toMatchObject({ status: 'failed', drawn: null }); expect(lost.last().caption).toContain('offline');
    isDown = false; lost.move({}); await settled(); expect(lost.last().status).toBe('drawn');
  });
  test('an answer for a place already left is not drawn', async () => {
    const answers: ((rgba: number[]) => void)[] = []; const { move, states, recent } = start(12, { text: async () => dates, pixels: () => new Promise((done) => answers.push(done)) }); await settled(); const first = answers.splice(0);
    move({ lng: 50, lat: 27 }); await settled(); first.forEach((done) => done(ground)); await settled(); expect(states.some((s) => s.status === 'drawn')).toBe(false);
    recent.stop(); answers.forEach((done) => done(ground)); await settled(); expect(states.some((s) => s.status === 'drawn')).toBe(false);
  });
  test('leave nothing behind, and do not touch a map that is gone', async () => {
    const { recent, layers, sources } = start(12); await settled(); recent.stop(); expect(layers.map((l) => l.id)).toEqual(['water', 'names']); expect(sources.size).toBe(0);
    const gone = start(12); await settled(); gone.close(); expect(() => gone.recent.stop()).not.toThrow();
  });
});