import { describe, expect, test } from 'vitest';
import { datesFrom, keysFrom, loadRegistry, newestPicture, recentCaption, recentDatesUrl, recentLayer, recentTileUrl, resolveStack, validateStyleMin } from '../src/index';

const registry = loadRegistry();
const { recent, sources, layers } = resolveStack(registry, { app: 'monitor', usage: 'personal', exposure: 'public', platform: 'web', consents: [], keys: keysFrom({}) });
const [viirs, s30, l30] = recent as [typeof recent[number], typeof recent[number], typeof recent[number]];
const TODAY = '2026-12-23';
const BUSAN = { lng: 128.82, lat: 35.08 };
const domain = (text: string) => `<Domains><DimensionDomain><ows:Identifier>time</ows:Identifier><Domain>${text}</Domain></DimensionDomain></Domains>`;

describe('daily imagery', () => {
  test('is offered apart from the stack: without a date it is not a source', () => {
    expect(recent.map((r) => r.id)).toEqual(['gibs-viirs-daily', 'gibs-hls-s30', 'gibs-hls-l30']);
    expect(JSON.stringify([sources, layers])).not.toContain('{DATE}');
  });
  test('reads ranges and single days, newest first, and nothing from an answer without dates', () => {
    expect(datesFrom(domain('2026-12-01,2026-12-20/2026-12-22/P1D'))).toEqual(['2026-12-22', '2026-12-21', '2026-12-20', '2026-12-01']);
    expect(datesFrom('<html>error</html>')).toEqual([]);
    expect(recentDatesUrl(s30, TODAY)).toMatch(/all\/2026-11-23--2026-12-23\.xml$/);
  });
  test('asks for the tile that holds the place', () => {
    expect(recentTileUrl({ ...s30, maxzoom: 11 }, '2026-12-21', BUSAN)).toMatch(/\/2026-12-21\/GoogleMapsCompatible_Level12\/11\/810\/1756\.png$/);
  });
  test('the whole-Earth picture is yesterday, not a day that is still being filled', async () => {
    const pick = await newestPicture([viirs], BUSAN, TODAY, { text: async () => domain('2026-12-01/2026-12-23/P1D'), size: async () => { throw new Error('not asked'); } });
    expect(pick?.date).toBe('2026-12-22');
  });
  test('the 30 m picture is the newest day with a picture here, of either satellite', async () => {
    const size = async (url: string) => (/HLS_L30.*2026-12-19|HLS_S30.*2026-12-17/.test(url) ? 150_000 : 334);
    const pick = await newestPicture([s30, l30], BUSAN, TODAY, { text: async () => domain('2026-12-10/2026-12-21/P1D'), size });
    expect([pick?.imagery.id, pick?.date]).toEqual(['gibs-hls-l30', '2026-12-19']);
    expect(recentCaption(pick!)).toBe('촬영 2026-12-19 · HLS Landsat, 30 m급');
    const { source, layer } = recentLayer(pick!);
    expect(validateStyleMin({ sources: { [layer.source]: source }, layers: [layer] }, registry, { platform: 'web' })).toEqual([]);
  });
  test('a place with no picture in the searched days gives null', async () => {
    expect(await newestPicture([s30, l30], BUSAN, TODAY, { text: async () => domain('2026-12-10/2026-12-21/P1D'), size: async () => 334 })).toBeNull();
  });
  test('the lint still catches a daily layer drawn past its last zoom', () => {
    const { source, layer } = recentLayer({ imagery: viirs, date: '2026-12-22' });
    const rules = validateStyleMin({ sources: { x: { ...source, maxzoom: 10 } }, layers: [{ ...layer, source: 'x' }] }, registry, { platform: 'web' }).map((v) => v.rule);
    expect(rules).toContain('gibs-maxzoom');
  });
});
