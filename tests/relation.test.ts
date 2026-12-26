import { describe, expect, test } from 'vitest';
import { validateStyleMin as specValidate } from '@maplibre/maplibre-gl-style-spec';
import {
  closeColours, groupLayers, groupLook, KINDS, liveSpots, ORDER_RING_IDS, OUTER_RADIUS, pickedLayer, placeLook, relationLayers, RINGS, RING_BOX, RING_IDS,
  ringEdge, ringImageId, ringOrder, ringRadius, ringRows, ringStrokes, ringSvg, SIDE_MARKS, STILL_PX, type PlaceRelation, type Ring, type RingLook,
} from '../src/index';

const LIKELY = { isLikely: true };
const plain = (ring: Ring, look: RingLook = {}) => ringStrokes(ring, look)[1]!;
const shapeOf = (ring: Ring, look: RingLook = {}) => ringSvg(ring, look).replace(/#[0-9a-f]{6}/g, '');

describe('rings', () => {
  test('rings differ for everyone by colour, and by pattern besides', () => {
    const colours = Object.fromEntries((['own', 'tender', 'coming', 'rival'] as const).map((ring) => [ring, RINGS[ring].color]));
    expect(closeColours(colours)).toEqual([]);
    for (const isFar of [false, true]) {
      const shapes = [shapeOf('tender', { isFar }), shapeOf('coming', { isFar }), shapeOf('pending', { isFar }), shapeOf('tender', { isFar, ...LIKELY }), shapeOf('coming', { isFar, ...LIKELY })];
      expect(new Set(shapes).size).toBe(5);
    }
    expect(shapeOf('record')).not.toBe(shapeOf('own'));
  });
  test('no ring is taken for the filling of a mark', () => {
    // Ships are as white as an order to come. They are arrows, and the dark ground inside the ring keeps them from under it.
    for (const ring of ['own', 'tender', 'coming'] as const) for (const [kind, { color, on }] of Object.entries(KINDS)) {
      if (on === 'line' || color === RINGS[ring].color || kind === 'ship') continue;
      expect(closeColours({ [ring]: RINGS[ring].color, [kind]: color }, { normal: 7, blind: 3 }), `${ring} and ${kind}`).toEqual([]);
    }
  });
  test('a dash is longer than it is wide at every radius', () => {
    const looks: RingLook[] = [{}, { isOuter: true }, LIKELY, { isOuter: true, ...LIKELY }, { isFar: true }, { isFar: true, ...LIKELY }];
    for (const look of looks) {
      const pieces = look.isFar ? 6 : 8;
      expect((2 * Math.PI * ringRadius('coming', look) * 0.6) / pieces / plain('coming', look).width).toBeGreaterThanOrEqual(1.8);
    }
  });
  test('a ring of dots is not fainter than the thin line it replaces', () => {
    const dots = (look: RingLook) => plain('pending', look).path.split('M').length - 1;
    expect([dots({}), dots({ isOuter: true }), dots({ isFar: true })]).toEqual([14, 18, 8]);
    for (const look of [{}, { isOuter: true }]) {
      const { width, opacity } = plain('pending', look);
      const ink = dots(look) * Math.PI * (width / 2) ** 2 * opacity;
      expect(ink / (2 * Math.PI * ringRadius('pending', look) * 1.1 * 0.6)).toBeGreaterThanOrEqual(0.7);
    }
  });
  test('the thickest ring is our own', () => {
    expect(RING_IDS.filter((ring) => plain(ring).width >= plain('own').width)).toEqual(['own']);
    expect(plain('record').color).toBe(plain('own').color);
  });
  test('round a green ring there is room for one more, and all of it stays in the box', () => {
    expect(OUTER_RADIUS - plain('coming', { isOuter: true, ...LIKELY }).width / 2).toBeGreaterThan(RINGS.own.radius + RINGS.own.width / 2);
    for (const ring of RING_IDS) for (const look of [LIKELY, { isOuter: true, ...LIKELY }]) expect(ringEdge(ring, look)).toBeLessThan(RING_BOX / 2);
    expect(ringEdge('own')).toBeCloseTo(14);
  });
  test('one badge stands at the upper right, the alert first', () => {
    const extra = (ring: Ring, look: RingLook) => ringStrokes(ring, look).slice(2);
    expect(extra('tender', LIKELY)).toHaveLength(2);
    expect(extra('tender', { isReach: true })).toHaveLength(3);
    expect(extra('tender', { ...LIKELY, hasAlert: true })).toEqual(extra('own', { hasAlert: true }).map((s) => ({ ...s, path: expect.any(String) as string })));
    expect(plain('tender', { ...LIKELY, hasAlert: true }).width).toBe(3.4);
    expect(extra('tender', { isReach: true, isFar: true })).toEqual([]);
    for (const ring of ['own', 'record', 'rival'] as const) expect(ringSvg(ring, LIKELY)).toBe(ringSvg(ring));
  });
  test('two looks have one name only where they are drawn alike', () => {
    const byId = new Map<string, string>();
    const sizes: RingLook[] = [{}, { isOuter: true }, { isFar: true }];
    for (const ring of RING_IDS) for (const size of sizes) for (const look of [{}, LIKELY, { isReach: true }, { hasAlert: true }, { hasAlert: true, ...LIKELY }]) {
      // From afar both green ones are discs.
      if (size.isFar && (ring === 'own' || ring === 'record')) continue;
      const id = ringImageId(ring, { ...size, ...look });
      const svg = ringSvg(ring, { ...size, ...look });
      expect(byId.get(id) ?? svg, id).toBe(svg);
      byId.set(id, svg);
    }
    expect(new Set(byId.values()).size).toBe(byId.size);
  });
  test('a legend takes its words from the app, in the order of the table', () => {
    expect(ringRows({ rival: 'B', own: 'A' }).map(({ id, label }) => [id, label])).toEqual([['own', 'A'], ['rival', 'B']]);
  });
});

describe('a place', () => {
  const at = (relation: PlaceRelation) => placeLook(relation);
  test('shows the order highest in rank, and a rival beside it as a dot', () => {
    expect(at({ others: ['rival', 'pending', 'tender'], isLikely: true })).toMatchObject({ ring: 'std-ring-tender-likely', outer: '', far: 'std-ring-tender-likely-far', side: 'std-side-rival-seen', ground: 13, tone: '#ffcb2e' });
    expect(at({ others: ['rival'] })).toMatchObject({ ring: 'std-ring-rival', side: '', ground: 0 });
    const fromTop = [ringOrder('tender', true), ringOrder('tender'), ringOrder('coming', true), ringOrder('coming'), ringOrder('pending', true), ringOrder('pending'), ringOrder('rival')];
    expect(fromTop).toEqual([...new Set(fromTop)].sort((a, b) => b - a));
    expect(ringOrder('own')).toBeGreaterThan(fromTop[0]!);
  });
  test('of our own has its green ring inside and one more outside', () => {
    expect(at({ own: 'live', others: ['coming'], isLikely: true })).toMatchObject({ ring: 'std-ring-own', outer: 'std-ring-coming-likely-outer', far: '', side: '', ground: 16.5, isLive: true });
    expect(at({ own: 'record' })).toMatchObject({ ring: 'std-ring-record', outer: '', isLive: false });
    expect(at({ own: 'live', hasAlert: true }).ring).toBe('std-ring-own-alert');
  });
  test('outer and state belong to our own places alone', () => {
    for (const other of [...ORDER_RING_IDS, 'rival'] as const) expect(at({ others: [other] })).toMatchObject({ outer: '', isLive: false });
    expect(at({})).toMatchObject({ ring: '', far: '', edge: 0 });
  });
  test('that cannot be is refused', () => {
    expect(() => at({ own: 'live', isLikely: true })).toThrow(/only an order/);
    expect(() => at({ others: ['rival'], isReach: true })).toThrow(/only an order/);
    expect(() => at({ others: ['coming'], isReach: true, isLikely: true })).toThrow(/not both/);
    expect(() => at({ hasAlert: true })).toThrow(/without a ring/);
  });
  test('a wave leaves outside the outermost mark, and only where it is live', () => {
    const looks = [at({ own: 'live' }), at({ own: 'live', others: ['coming'], isLikely: true }), at({ own: 'record' }), at({ others: ['tender'] })];
    const spots = liveSpots(looks.map((look, i) => ({ lat: 0, lon: i, look })));
    expect(spots.map(({ from }) => from)).toEqual([expect.closeTo(14, 5), expect.closeTo(19.5, 5)]);
  });
  test('the still ring never lies on an outer ring', () => {
    const { edge } = at({ own: 'live', others: ['tender'], isLikely: true });
    expect(edge + STILL_PX - 1.5).toBeGreaterThan(OUTER_RADIUS + 3.4 / 2 + 1.3);
  });
});

describe('the layers', () => {
  const source = { type: 'geojson', data: { type: 'FeatureCollection', features: [] } };
  test('are what MapLibre takes', () => {
    const { ground, rings, far } = relationLayers('places');
    const style = { version: 8, glyphs: 'https://example.test/{fontstack}/{range}.pbf', sources: { places: source, groups: source, picked: source }, layers: [ground, ...rings, far, ...groupLayers('groups'), pickedLayer('picked')] };
    expect(specValidate(style as never).map(({ message }) => message)).toEqual([]);
  });
  test('far away a tender has no number', () => {
    const { far } = relationLayers('places');
    expect(far).toMatchObject({ maxzoom: 4.5 });
    expect(far.layout).not.toHaveProperty('text-field');
    expect(groupLayers('groups').filter(({ layout }) => layout?.['text-field'])).toHaveLength(1);
  });
  test('a disc names its picture, and is hollow where the places are only on record', () => {
    expect(groupLook({ state: 'live', members: Array(14), more: { count: 2, tone: '#ffcb2e', hasLikely: true } })).toEqual({ count: 14, isLive: true, disc: 'std-group-10', more: 'std-more-2-ffcb2e-likely' });
    expect(groupLook({ state: 'record', members: [1], more: null })).toEqual({ count: 1, isLive: false, disc: '', more: '' });
  });
  test('the corners round what is picked stand clear of every ring', () => {
    const [, white] = SIDE_MARKS.picked;
    const xs = [...white.path.matchAll(/[ML]([\d.]+) /g)].map(([, x]) => Number(x));
    expect(Math.min(...xs)).toBeCloseTo(3);
    expect(RING_BOX / 2 - 3).toBeGreaterThan(OUTER_RADIUS + 1.7);
  });
});
