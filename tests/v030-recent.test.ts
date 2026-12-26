import { describe, expect, test } from 'vitest';
import { datesFrom, keysFrom, loadRegistry, newestPicture, PHOTO_TONES, readPicture, recentCaption, recentDatesUrl, recentLayer, recentTileUrl, resolveStack, validateStyleMin } from '../src/index';

const registry = loadRegistry();
const { recent, sources, layers } = resolveStack(registry, { app: 'web-app', usage: 'personal', exposure: 'public', platform: 'web', consents: [], keys: keysFrom({}) });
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
  const tile = (rgba: number[], count = 100) => Array.from({ length: count }, () => rgba).flat();
  const CLEAR = tile([60, 90, 70, 255]);
  const CLOUD = tile([245, 246, 250, 255]);
  const EMPTY = tile([0, 0, 0, 0]);
  const DAYS = domain('2026-12-10/2026-12-21/P1D');
  const look = (pictures: Record<string, number[]>) => ({
    text: async () => DAYS,
    pixels: async (url: string) => Object.entries(pictures).find(([part]) => url.includes(part.split(' ')[0]!) && url.includes(part.split(' ')[1]!))?.[1] ?? EMPTY,
  });
  test('the whole-Earth picture is yesterday, not a day that is still being filled', async () => {
    const pick = await newestPicture([viirs], BUSAN, TODAY, { text: async () => domain('2026-12-01/2026-12-23/P1D'), pixels: async () => { throw new Error('not asked'); } });
    expect(pick?.date).toBe('2026-12-22');
  });
  test('the 30 m picture is the newest clear day here, of either satellite, past empty and clouded days', async () => {
    const pick = await newestPicture([s30, l30], BUSAN, TODAY, look({ 'HLS_L30 2026-12-20': CLOUD, 'HLS_L30 2026-12-16': CLEAR, 'HLS_S30 2026-12-14': CLEAR }));
    expect([pick?.imagery.id, pick?.date, pick?.cloudy]).toEqual(['gibs-hls-l30', '2026-12-16', false]);
    expect(recentCaption(pick!, 12)).toBe('촬영 2026-12-16 · HLS Landsat, 30 m급');
    const { source, layer } = recentLayer(pick!);
    expect(validateStyleMin({ sources: { [layer.source]: source }, layers: [layer] }, registry, { platform: 'web' })).toEqual([]);
  });
  test('with clouded days only, the clearest one is shown and says so', async () => {
    const pick = await newestPicture([s30, l30], BUSAN, TODAY, look({ 'HLS_L30 2026-12-20': CLOUD, 'HLS_S30 2026-12-12': [...tile([245, 246, 250, 255], 40), ...tile([60, 90, 70, 255], 60)] }));
    expect([pick?.date, pick?.cloudy]).toEqual(['2026-12-12', true]);
    expect(recentCaption(pick!, 12)).toMatch(/구름 많음$/);
  });
  test('desert is not cloud; a tile cut by the edge of the pass counts as partly empty', () => {
    expect(readPicture(tile([222, 200, 160, 255])).cloud).toBe(0);
    expect(readPicture([...EMPTY, ...CLEAR]).empty).toBe(0.5);
  });
  test('a place with no picture in the searched days gives null', async () => {
    expect(await newestPicture([s30, l30], BUSAN, TODAY, look({}))).toBeNull();
  });
  test('the caption gives a date only at the zooms where the picture is drawn', () => {
    const pick = { imagery: s30, date: '2026-12-17', cloudy: false };
    for (const zoom of [6, 10.9, 14, 17]) expect(recentCaption(pick, zoom)).not.toContain('2026-12-17');
    for (const zoom of [11, 13.9]) expect(recentCaption(pick, zoom)).toContain('촬영 2026-12-17');
    expect(recentCaption({ ...pick, imagery: viirs }, 3)).toContain('촬영 2026-12-17');
  });
  test('the picture has the tone of the other photos and stays off the zooms where the pass has holes', () => {
    const pick = { imagery: s30, date: '2026-12-17' };
    expect(recentLayer(pick).layer).toMatchObject({ minzoom: 11, maxzoom: 14, paint: { 'raster-saturation': 0, 'raster-brightness-max': 1 } });
    expect(recentLayer(pick, 'muted').layer.paint).toEqual({ 'raster-saturation': PHOTO_TONES.muted.saturation, 'raster-brightness-max': PHOTO_TONES.muted.brightnessMax });
  });
  test('the lint still catches a daily layer drawn past its last zoom', () => {
    const { source, layer } = recentLayer({ imagery: viirs, date: '2026-12-22' });
    const rules = validateStyleMin({ sources: { x: { ...source, maxzoom: 10 } }, layers: [{ ...layer, source: 'x' }] }, registry, { platform: 'web' }).map((v) => v.rule);
    expect(rules).toContain('gibs-maxzoom');
  });
});
