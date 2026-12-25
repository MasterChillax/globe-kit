import { describe, expect, test } from 'vitest';
import { CLOSE_PX, GROUP_PX, groupPlaces, MOST_SPREAD, pixelsApart, SPREAD_PX, spreadRings, type OrderPlace } from '../src/index';

const SCALE = 4;
const PX = (512 * 2 ** SCALE) / 360;
/** Pixels to the east and to the north of a place. */
const at = (east: number, north: number, lat = 0, lon = 0) => ({ lat: lat + north / PX, lon: lon + east / PX / Math.cos((lat * Math.PI) / 180) });

describe('groups', () => {
  const own = (state: 'live' | 'record', east: number, north = 0) => ({ state, ...at(east, north) });
  test('groups hold places of one state', () => {
    const groups = groupPlaces([own('live', 0), own('live', 20), own('record', 10), own('live', 200)], SCALE);
    expect(groups.map(({ state, members }) => [state, members.length]).sort()).toEqual([['live', 1], ['live', 2], ['record', 1]]);
  });
  test('stand farther apart than their discs are wide', () => {
    const groups = groupPlaces(Array.from({ length: 30 }, (_, i) => own('live', (i * 37) % 210, (i * 53) % 130)), SCALE);
    expect(groups.reduce((sum, { members }) => sum + members.length, 0)).toBe(30);
    for (const [i, one] of groups.entries()) for (const other of groups.slice(i + 1)) expect(pixelsApart(one, other, SCALE)).toBeGreaterThanOrEqual(GROUP_PX - 1e-6);
  });
  test('a live and a recorded disc on the same place stand side by side, their numbers apart', () => {
    for (const east of [0, 12]) {
      const groups = groupPlaces([own('live', 0), own('live', 1), own('record', east)], SCALE);
      expect(groups.map(({ state, members }) => [state, members.length]).sort()).toEqual([['live', 2], ['record', 1]]);
      const [one, other] = groups as [typeof groups[0], typeof groups[0]];
      expect(pixelsApart(one, other, SCALE)).toBeGreaterThanOrEqual(GROUP_PX);
      expect(pixelsApart(one, other, SCALE)).toBeLessThan(GROUP_PX + 1);
    }
  });
  test('discs of both states come clear of all others in a crowd, also far north', () => {
    const crowd = Array.from({ length: 40 }, (_, i) => ({ state: i % 3 ? 'live' as const : 'record' as const, ...at((i * 37) % 210, (i * 53) % 130, 60, 10) }));
    const groups = groupPlaces(crowd, SCALE);
    for (const [i, one] of groups.entries()) for (const other of groups.slice(i + 1)) expect(pixelsApart(one, other, SCALE)).toBeGreaterThanOrEqual(GROUP_PX - 1);
  });
  test('a disc that stands clear stays where its places are', () => {
    const groups = groupPlaces([own('live', 0), own('record', GROUP_PX + 1)], SCALE);
    expect(groups.find(({ state }) => state === 'live')).toMatchObject(at(0, 0));
  });
  test('count the orders under them, in the colour of the highest, whichever comes first', () => {
    const order = (east: number, rank: number, tone: string, isLikely = false): OrderPlace => ({ ...at(east, 0), order: rank, tone, isLikely });
    const orders = [order(10, 2, '#cccccc', true), order(-20, 4, '#ffcc00'), order(300, 5, '#ff0000')];
    for (const list of [orders, [...orders].reverse()]) {
      const [group] = groupPlaces([own('live', 0)], SCALE, { orders: list });
      expect(group!.more).toMatchObject({ count: 2, order: 4, tone: '#ffcc00', hasLikely: true });
      expect(new Set(group!.more!.orders)).toEqual(new Set(orders.slice(0, 2)));
    }
    expect(groupPlaces([own('live', 0)], SCALE)[0]!.more).toBeNull();
  });
});

describe('rings that lie on one another', () => {
  test('two stand level and clear of one another, each name on the side away from the other', () => {
    const moved = spreadRings([{ id: 'a', ...at(2, 1, 54, -128) }, { id: 'b', ...at(0, 0, 54, -128) }], SCALE);
    const [east, west] = [moved.get('a')!, moved.get('b')!];
    expect(pixelsApart(east, west, SCALE)).toBeCloseTo(SPREAD_PX, 0);
    expect(west.lon).toBeLessThan(east.lon);
    expect([west.side, east.side]).toEqual(['west', 'east']);
  });
  test('places on the very same spot are told apart too', () => {
    const all = [...spreadRings([1, 2, 3, 4].map((id) => ({ id, ...at(0, 0) })), SCALE).values()];
    expect(all).toHaveLength(4);
    for (const [i, one] of all.entries()) for (const other of all.slice(i + 1)) expect(pixelsApart(one, other, SCALE)).toBeGreaterThan(SPREAD_PX - 1);
  });
  test('what stands clear stays where it is, and so does a crowd', () => {
    expect(spreadRings([{ id: 1, ...at(0, 0) }, { id: 2, ...at(CLOSE_PX + 1, 0) }], SCALE).size).toBe(0);
    expect(spreadRings(Array.from({ length: MOST_SPREAD + 1 }, (_, id) => ({ id, ...at(0, 0) })), SCALE).size).toBe(0);
  });
  test('two on either side of the date line are neighbours', () => {
    const moved = spreadRings([{ id: 1, lat: 0, lon: 179.95 }, { id: 2, lat: 0, lon: -179.95 }], SCALE);
    expect(pixelsApart(moved.get(1)!, moved.get(2)!, SCALE)).toBeCloseTo(SPREAD_PX, 0);
  });
});
