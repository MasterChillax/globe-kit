import { describe, expect, test } from 'vitest';
import {
  ALERT, alertRow, MOST_WAVES, closeColours, colourDistance, contrast, groupRadius, KINDS, KIND_IDS, legendRows, linePaint, LINE_EDGE, MAIN_COLOR, markImageId, markPaint, markSvg, POWER_FUEL, pulseReach, pulseSpots, pulseValues, SEA_MARKS, STAGE_IDS, startPulse, SUPPLIER_COLORS, VOLTAGE, type Kind, type PulseMap,
} from '../src/index';

const LAND = '#1a2438';
const WATER = '#0a101d';
const colours = (...ids: Kind[]) => Object.fromEntries(ids.map((id) => [id, KINDS[id].color]));
const all = Object.fromEntries(KIND_IDS.map((id) => [KINDS[id].color, KINDS[id].color]));

describe('the measure', () => {
  test('is zero for one colour, 100 from black to white, and sees what a colour blind reader does not', () => {
    expect(colourDistance('#336699', '#336699')).toBe(0);
    expect(colourDistance('#000000', '#ffffff')).toBeCloseTo(100, 0);
    expect(contrast('#000000', '#ffffff')).toBeCloseTo(21, 5);
    expect(colourDistance('#c8635a', '#7e8a3a')).toBeGreaterThan(15);
    expect(closeColours({ red: '#c8635a', olive: '#8f8a3a' })[0]?.blind).toBeLessThan(8);
    expect(() => colourDistance('red', '#ffffff')).toThrow(/#rrggbb/);
  });
  test('finds the pair the first draft of the table failed on: two orange lines', () => {
    expect(closeColours({ oil: '#e08a4a', cable: '#f2917a' })).toHaveLength(1);
  });
});

describe('the table', () => {
  test('marks of one shape, and lines, differ for everyone by colour alone', () => {
    expect(closeColours(colours('own', 'power', 'landing'))).toEqual([]);
    expect(closeColours(colours('rival', 'unknown', 'own'))).toEqual([]);
    expect(closeColours(colours('industry', 'substation', 'port'))).toEqual([]);
    expect(closeColours(colours('gasPipe', 'oilPipe', 'powerLine', 'cable'))).toEqual([]);
  });
  test('any two kinds differ, whatever their shapes', () => {
    expect(closeColours(all, { normal: 12, blind: 6 })).toEqual([]);
  });
  test('every kind stands out on the dark land and water', () => {
    for (const id of KIND_IDS) for (const ground of [LAND, WATER]) expect(contrast(KINDS[id].color, ground), `${id} on ${ground}`).toBeGreaterThan(3.8);
  });
  test('an alert is not taken for industry, a cable or an oil pipe, and says so in the legend', () => {
    expect(closeColours({ alert: ALERT.color, cable: KINDS.cable.color })).toEqual([]);
    // Industry is a square without the exclamation mark; by colour alone the two reds lie closer than two lines may.
    expect(closeColours({ alert: ALERT.color, industry: KINDS.industry.color }, { normal: 9, blind: 6 })).toEqual([]);
    expect(alertRow()).toMatchObject({ label: '끊김·경보' });
  });
  test('green is the main colour alone', () => {
    for (const id of KIND_IDS.filter((k) => k !== 'own')) {
      const [r, g, b] = [1, 3, 5].map((i) => parseInt(KINDS[id].color.slice(i, i + 2), 16)) as [number, number, number];
      expect(g > r * 1.1 && g > b * 1.1, id).toBe(false);
    }
  });
  test('the second layer separates within each set', () => {
    expect(closeColours(Object.fromEntries(Object.entries(POWER_FUEL).map(([k, v]) => [k, v.color])))).toEqual([]);
    expect(closeColours({ own: MAIN_COLOR, ...SUPPLIER_COLORS, unknown: KINDS.unknown.color }, { normal: 15, blind: 8 })).toEqual([]);
    expect(closeColours(Object.fromEntries(Object.entries(SEA_MARKS).map(([k, v]) => [k, v.color])))).toEqual([]);
    const light = VOLTAGE.map(({ color }) => contrast(color, LAND));
    expect([...light].sort((a, b) => a - b)).toEqual(light);
  });
});

describe('marks', () => {
  test('a stage changes the filling, never the colour or the shape', () => {
    const [running, building, planned, resting] = STAGE_IDS.map((stage) => markPaint('gas', stage));
    expect(running!.fill).toBe(KINDS.gas.color);
    expect([building!.stroke, planned!.stroke]).toEqual([KINDS.gas.color, KINDS.gas.color]);
    expect([building!.hasCore, planned!.hasCore]).toEqual([true, false]);
    expect(resting!.stroke).toBe(KINDS.unknown.color);
    for (const stage of STAGE_IDS) expect(markSvg('gas', stage)).toContain(KINDS.gas.path);
  });
  test('a tint of the app keeps the shape', () => {
    expect(markSvg('power', 'running', POWER_FUEL.solar.color)).toContain(KINDS.power.path);
    expect(markPaint('power', 'running', POWER_FUEL.solar.color).fill).toBe(POWER_FUEL.solar.color);
  });
  test('every picture has a name of its own, which no map style brings', () => {
    const ids = KIND_IDS.flatMap((kind) => STAGE_IDS.flatMap((stage) => [markImageId(kind, stage), markImageId(kind, stage, 'solar')]));
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^std-mark-/);
  });
  test('a legend keeps the order of the table however it is asked', () => {
    expect(legendRows(['cable', 'own', 'gas']).map((r) => r.id)).toEqual(['own', 'gas', 'cable']);
  });
  test('the disc grows from one place to ten and no further', () => {
    expect([groupRadius(1), groupRadius(10), groupRadius(500)]).toEqual([9.4, 13, 13]);
  });
  test('a line lies on a wider edge over a photo', () => {
    const width = (edge: number) => linePaint('oilPipe', 'planned', { edge }).edge['line-width'] as number;
    expect(width(LINE_EDGE.photo)).toBeGreaterThan(width(LINE_EDGE.map));
    expect(linePaint('oilPipe', 'running').line).not.toHaveProperty('line-dasharray');
    expect(linePaint('oilPipe', 'planned').line).toHaveProperty('line-dasharray');
  });
});

describe('waves', () => {
  const at = (lon: number, lat: number, more = {}) => ({ lon, lat, ...more });
  test('are of the main colour unless the app says otherwise', () => {
    expect(pulseSpots([at(0, 0), at(90, 0, { color: '#f7768e' })], 2).map((s) => s.color).sort()).toEqual([MAIN_COLOR, '#f7768e'].sort());
  });
  test('places that lie together send one, from the bigger mark; two colours each send their own', () => {
    expect(pulseSpots([at(10, 50), at(10.01, 50, { from: 13 })], 3)).toEqual([{ lon: 10.01, lat: 50, color: MAIN_COLOR, from: 13 }]);
    expect(pulseSpots([at(10, 50), at(10.01, 50, { color: '#f7768e' })], 3)).toHaveLength(2);
    expect(pulseSpots([at(10, 50), at(10.01, 50)], 16)).toHaveLength(2);
    expect(pulseSpots([at(179.99, 0), at(-179.99, 0)], 3)).toHaveLength(1);
  });
  test('lie under the layer they are given, and on top where that is not on the map', () => {
    const added = (under?: string) => {
      const calls: (string | undefined)[] = [];
      const map = { addLayer: (_: unknown, before?: string) => { calls.push(before); }, getLayer: (id: string) => (id === 'discs' ? {} : undefined) } as unknown as PulseMap;
      startPulse(map, true, under === undefined ? {} : { under });
      return calls;
    };
    expect([added('discs'), added('gone'), added()]).toEqual([['discs'], [undefined], [undefined]]);
  });
  test('run less far where there are many, or the map is narrow', () => {
    expect([pulseReach(3, 1200), pulseReach(20, 1200), pulseReach(3, 390)]).toEqual([40, 30, 20]);
  });
  test('never cover the map: a whole globe of places sends a few, and close up each its own', () => {
    const globe = Array.from({ length: 600 }, (_, i) => at(((i * 137.5) % 360) - 180, (Math.asin(1 - (2 * (i + 0.5)) / 600) * 180) / Math.PI));
    const sent = pulseSpots(globe, 1.6).length;
    expect(sent).toBeLessThanOrEqual(MOST_WAVES);
    expect(sent).toBeGreaterThan(MOST_WAVES / 3);
    expect(pulseSpots(globe.slice(0, 30), 9)).toHaveLength(30);
  });
  test('never flash together: the places start all through the beat', () => {
    const values = pulseValues(pulseSpots(Array.from({ length: 24 }, (_, i) => at(120 + (i % 6) * 2, 30 + Math.floor(i / 6) * 2)), 6));
    const times = Array.from({ length: 24 }, (_, i) => values[i * 7 + 5]!);
    for (const quarter of [0, 1, 2, 3]) expect(times.filter((t) => Math.floor(t * 4) === quarter).length, `quarter ${quarter}`).toBeLessThan(13);
    expect(new Set(times.map((t) => t.toFixed(3))).size).toBeGreaterThan(20);
  });
  test('bring place, colour, beat and start to the shader, seven numbers each', () => {
    const values = pulseValues(pulseSpots([at(0, 0, { color: '#ff0000' })], 3));
    expect([...values]).toEqual([0.5, 0.5, 1, 0, 0, 0, 5]);
  });
});
