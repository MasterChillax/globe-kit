import type { Provider } from './types';
import type { RasterSourceSpec } from './resolve-stack';
import { darkFrom, daylightUrl } from './daylight';
import { DEFAULT_TONE, PHOTO_TONES, type PhotoTone } from './tone';

/** Daily NASA imagery. The date is not in the registry: it is looked up, chosen for the place, and shown to the viewer. */
export interface RecentImagery {
  id: string;
  label: string;
  /** Tile URL template with {DATE}, {z}, {y}, {x}. */
  tiles: string;
  /** NASA's list of dates with {FROM} and {TO}. */
  datesUrl: string;
  tileSize: number;
  maxzoom: number;
  /** Farther out a 30 m picture shows the edges of the day's pass: empty tiles, a chessboard. */
  layerMinzoom: number;
  layerMaxzoom: number;
  attribution: string;
  /** Days before today that must have passed: a whole-Earth day is only complete the day after. */
  settleDays: number;
  /** 0 = every day covers every place. Otherwise a satellite returns after some days, and this many are searched. */
  lookbackDays: number;
  /** The picture is black where the sun stood low (daylight.ts). */
  blackInLowSun?: boolean;
}

export function recentImageryOf(p: Provider): RecentImagery {
  if (!p.recent) throw new Error(`globe-kit registry: ${p.id} is daily imagery without its date rule`);
  return { id: p.id, tiles: p.tiles![0]!, tileSize: p.tileSize!, maxzoom: p.maxzoom!, layerMinzoom: p.layerMinzoom ?? 0, layerMaxzoom: p.layerMaxzoom!, attribution: p.attribution, ...p.recent };
}

const DAY_MS = 86_400_000;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const shift = (date: string, days: number): string => new Date(Date.parse(date) + days * DAY_MS).toISOString().slice(0, 10);
const DATE_WINDOW_DAYS = 30;

export function recentDatesUrl(imagery: RecentImagery, today: string): string {
  return imagery.datesUrl.replace('{FROM}', shift(today, -DATE_WINDOW_DAYS)).replace('{TO}', today);
}

/** The dates in NASA's answer, newest first. It lists single days and ranges: `2026-12-01,2026-12-10/2026-12-21/P1D`. */
export function datesFrom(xml: string): string[] {
  const text = /<Domain>([^<]*)<\/Domain>/.exec(xml)?.[1] ?? '';
  const dates = new Set<string>();
  for (const part of text.split(',')) {
    const [from, to = from] = part.trim().split('/');
    if (!from || !to || !DATE.test(from) || !DATE.test(to)) continue;
    for (let date = from; date <= to; date = shift(date, 1)) dates.add(date);
  }
  return [...dates].sort().reverse();
}

export function recentTileUrl(imagery: RecentImagery, date: string, place: { lng: number; lat: number }): string {
  const n = 2 ** imagery.maxzoom;
  const lat = (place.lat * Math.PI) / 180;
  const x = Math.floor(((place.lng + 180) / 360) * n);
  const y = Math.floor(((1 - Math.asinh(Math.tan(lat)) / Math.PI) / 2) * n);
  return imagery.tiles.replace('{DATE}', date).replace('{z}', String(imagery.maxzoom)).replace('{x}', String(x)).replace('{y}', String(y));
}

export interface RecentPorts {
  text(url: string): Promise<string>;
  /** The tile as RGBA bytes. */
  pixels(url: string): Promise<ArrayLike<number>>;
}
export interface RecentPick { imagery: RecentImagery; date: string; cloudy: boolean }

const CLEAR_ENOUGH = 0.25;
const WHOLE_ENOUGH = 0.02;
const DAYS_AT_ONCE = 4;

/** Shares of a tile that are empty and that are cloud: bright and without colour. Snow and salt read as cloud too. */
export function readPicture(rgba: ArrayLike<number>): { empty: number; cloud: number } {
  let empty = 0;
  let cloud = 0;
  const count = rgba.length / 4;
  for (let i = 0; i < rgba.length; i += 4) {
    const [r, g, b, a] = [rgba[i]!, rgba[i + 1]!, rgba[i + 2]!, rgba[i + 3]!];
    if (a < 128) empty += 1;
    else if (Math.min(r, g, b) > 170 && Math.max(r, g, b) - Math.min(r, g, b) < 40) cloud += 1;
  }
  return { empty: empty / count, cloud: cloud / count };
}

/**
 * The newest clear picture of a place among satellites of one grade; with none clear, the clearest one, marked cloudy;
 * with no picture at all, null. The 30 m satellites pass a place every few days, answer an empty tile on the others, and
 * see clouds as they are, so the tile at the place is looked at, newest first.
 */
export async function newestPicture(candidates: readonly RecentImagery[], place: { lng: number; lat: number }, today: string, ports: RecentPorts): Promise<RecentPick | null> {
  const days = (await Promise.all(candidates.map(async (imagery) => {
    const settled = shift(today, -imagery.settleDays);
    const dates = datesFrom(await ports.text(recentDatesUrl(imagery, today))).filter((date) => date <= settled);
    return dates.slice(0, imagery.lookbackDays || 1).map((date) => ({ imagery, date }));
  }))).flat().sort((a, b) => b.date.localeCompare(a.date));
  let clearest: { pick: RecentPick; flaw: number } | null = null;
  for (let i = 0; i < days.length; i += DAYS_AT_ONCE) {
    const seen = await Promise.all(days.slice(i, i + DAYS_AT_ONCE).map(async (day) =>
      ({ day, picture: day.imagery.lookbackDays ? readPicture(await ports.pixels(recentTileUrl(day.imagery, day.date, place))) : { empty: 0, cloud: 0 } })));
    for (const { day, picture: { empty, cloud } } of seen) {
      if (empty <= WHOLE_ENOUGH && cloud <= CLEAR_ENOUGH) return { ...day, cloudy: false };
      if (empty < 0.5 && empty + cloud < (clearest?.flaw ?? Infinity)) clearest = { pick: { ...day, cloudy: cloud > CLEAR_ENOUGH }, flaw: empty + cloud };
    }
  }
  return clearest?.pick ?? null;
}

/** The ports in a browser. NASA answers with CORS open, and nothing is kept. */
export function browserPorts(): RecentPorts {
  const get = async (url: string): Promise<Response> => {
    const answer = await fetch(url);
    if (!answer.ok) throw new Error(`NASA GIBS HTTP ${answer.status}`);
    return answer;
  };
  return {
    text: async (url) => (await get(url)).text(),
    pixels: async (url) => {
      const bitmap = await createImageBitmap(await (await get(url)).blob());
      const context = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d')!;
      context.drawImage(bitmap, 0, 0);
      return context.getImageData(0, 0, bitmap.width, bitmap.height).data;
    },
  };
}

export const RECENT_LAYER = 'std-recent';

export interface RecentLayer { id: string; type: 'raster'; source: string; minzoom: number; maxzoom: number; paint: Record<string, number> }

/**
 * Source and layer for a pick, in the tone of the other photos. Put the layer under the style's first name, above the photo.
 * `hasDaylight`: the page has given loadDaylight() to the map, so the black of the low sun can be taken out.
 */
export function recentLayer({ imagery, date }: Pick<RecentPick, 'imagery' | 'date'>, tone: PhotoTone = DEFAULT_TONE, hasDaylight = false): { source: RasterSourceSpec; layer: RecentLayer } {
  const { saturation, brightnessMax } = PHOTO_TONES[tone];
  const url = imagery.tiles.replace('{DATE}', date);
  return {
    source: { type: 'raster', tiles: [hasDaylight && imagery.blackInLowSun ? daylightUrl(url) : url], tileSize: imagery.tileSize, maxzoom: imagery.maxzoom, attribution: imagery.attribution },
    layer: { id: RECENT_LAYER, type: 'raster', source: RECENT_LAYER, minzoom: imagery.layerMinzoom, maxzoom: imagery.layerMaxzoom, paint: { 'raster-saturation': saturation, 'raster-brightness-max': brightnessMax } },
  };
}

/** What the screen must say at this zoom: the day of the picture while it is drawn, and where to find it when it is not. */
export function recentCaption({ imagery, date, cloudy }: RecentPick, zoom: number): string {
  if (zoom < imagery.layerMinzoom) return `${imagery.label}: 더 가까이 가면 보입니다(줌 ${imagery.layerMinzoom}부터)`;
  if (zoom >= imagery.layerMaxzoom) return `${imagery.label}: 더 멀어지면 보입니다(줌 ${imagery.layerMaxzoom}까지)`;
  const dark = imagery.blackInLowSun ? darkFrom(date) : null;
  const without = dark ? ` · ${dark.side === 'north' ? '북위' : '남위'} ${dark.latitude}°쯤부터는 해가 낮아 사진 없음` : '';
  return `촬영 ${date} · ${imagery.label}${cloudy ? ' · 구름 많음' : ''}${without}`;
}
