import { describe, expect, test } from 'vitest';
import { createBasemap, FIRST_VIEW, keysFrom, loadRegistry, nearPicturesFrom, RECENT_LAYER, resolveStack, startRecent, viewBlocked, VIEWS, type RecentMap, type RecentPorts, type RecentState } from '../src/index';

const stack = resolveStack(loadRegistry(), { app: 'app-a', usage: 'personal', exposure: 'public', platform: 'web', consents: [], keys: keysFrom({}) });
const dates = '<Domains><DimensionDomain><Domain>2026-12-10/2026-12-24/P1D</Domain></DimensionDomain></Domains>';
const ground = new Array(64).fill([60, 80, 50, 255]).flat();

function fakeMap(zoom: number) {
  const at = { lng: 129, lat: 35, zoom }; const layers = [{ id: 'water', type: 'fill' }, { id: 'names', type: 'symbol' }]; const sources = new Map<string, { tiles: string[] }>(); let moved = () => {}; let isGone = false;
  const alive = (): void => { if (isGone) throw new TypeError('the map is gone'); };
  const map: RecentMap = {
    // As MapLibre does: a map that is gone has no style to change.
    getCenter: () => at, getZoom: () => at.zoom, getStyle: () => (isGone ? undefined : { layers }), getLayer: (id) => layers.find((l) => l.id === id), getSource: (id) => sources.get(id),
    addSource: (id, source) => { alive(); sources.set(id, source); }, addLayer: (layer, before) => { alive(); layers.splice(layers.findIndex((l) => l.id === before), 0, layer); },
    removeLayer: (id) => { alive(); layers.splice(layers.findIndex((l) => l.id === id), 1); }, removeSource: (id) => { alive(); sources.delete(id); }, on: (_, l) => { moved = l; }, off: () => { moved = () => {}; },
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
    expect(VIEWS.map((v) => v.id)).toEqual(['auto', 'satellite', 'korea', 'dark', 'night']);
    expect(VIEWS[0].id).toBe(FIRST_VIEW);
    const basemap = createBasemap({ version: 8, sources: {}, layers: [] }, stack);
    for (const { id } of VIEWS) expect(() => basemap.states({ view: id })).not.toThrow();
  });
});

describe('a view that cannot be picked', () => {
  const korea = { west: 126, south: 34, east: 130, north: 38 };
  const gulf = { west: 48, south: 22, east: 56, north: 28 };
  const all = resolveStack(loadRegistry(), { app: 'app-a', usage: 'personal', exposure: 'public', platform: 'web', consents: [], keys: keysFrom({ ARCGIS_API_KEY: '{ARCGIS_API_KEY}', VWORLD_KEY: '{VWORLD_KEY}' }) });
  test('with every key: the Korean one only where Korea is in view, even at its edge', () => {
    expect(viewBlocked(all, 'korea', korea)).toBeNull();
    expect(viewBlocked(all, 'korea', gulf)).toBe('한국 안에서만');
    expect(viewBlocked(all, 'korea', { west: 100, south: 0, east: 127, north: 36 })).toBeNull();
    // Over the Pacific, after a turn of the globe, and across the date line.
    for (const [west, east] of [[-260, -80], [486, 490], [120, 240]] as const) expect(viewBlocked(all, 'korea', { ...korea, west, east })).toBeNull();
    expect(viewBlocked(all, 'korea', { ...korea, west: -170, east: -60 })).toBe('한국 안에서만');
    for (const id of ['auto', 'satellite', 'dark', 'night'] as const) expect(viewBlocked(all, id, gulf)).toBeNull();
  });
  test('without a key says so, and the automatic and the dark one are always there', () => {
    expect(viewBlocked(stack, 'satellite', korea)).toBe('위성 사진: 키 없음');
    expect(viewBlocked(stack, 'korea', korea)).toBe('한국 상세 사진: 키 없음');
    for (const id of ['auto', 'dark', 'night'] as const) expect(viewBlocked(stack, id, korea)).toBeNull();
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
    const early = start(12); early.close(); await settled(); expect(early.states.map((s) => s.status)).toEqual(['looking']);
  });
  test('the first of two questions about one place may fail late: the second one counts', async () => {
    const asks: { fail: () => void; answer: () => void }[] = [];
    const { move, last } = start(12, { text: () => new Promise((done, lost) => asks.push({ fail: () => lost(new Error('offline')), answer: () => done(dates) })), pixels: async () => ground });
    const first = asks.splice(0); move({ lng: 50, lat: 27 }); asks.splice(0); move({ lng: 129, lat: 35 });
    first.forEach((a) => a.fail()); await settled(); expect(last().status).toBe('looking');
    for (let round = 0; round < 5; round += 1) { asks.splice(0).forEach((a) => a.answer()); await settled(); }
    expect(last().status).toBe('drawn');
  });
  test('while the closer picture is looked for, the farther one is not called it', async () => {
    let isHeld = false; const { move, last, states } = start(6, { text: async () => dates, pixels: () => (isHeld ? new Promise(() => {}) : Promise.resolve(ground)) }); await settled(); expect(last().status).toBe('drawn');
    isHeld = true; move({ zoom: 12 }); const before = states.length; move({ zoom: 12.2 }); await settled();
    expect([states.length, last().status]).toEqual([before, 'looking']);
  });
  test('ask for the same place after a turn of the globe to the west', async () => {
    let asks = 0; const { move } = start(12, { text: async () => { asks += 1; return dates; }, pixels: async () => ground }); await settled(); const before = asks;
    move({ lng: 129 - 720 }); await settled(); expect(asks).toBe(before);
  });
});