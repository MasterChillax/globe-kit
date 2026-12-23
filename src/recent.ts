import type { Provider } from './types';
import type { RasterSourceSpec } from './resolve-stack';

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
  layerMaxzoom: number;
  attribution: string;
  /** Days before today that must have passed: a whole-Earth day is only complete the day after. */
  settleDays: number;
  /** 0 = every day covers every place. Otherwise a satellite returns after some days, and this many are searched. */
  lookbackDays: number;
  /** A tile up to this size carries no picture. */
  blankMaxBytes: number;
}

export function recentImageryOf(p: Provider): RecentImagery {
  if (!p.recent) throw new Error(`globe-kit registry: ${p.id} is daily imagery without its date rule`);
  return { id: p.id, tiles: p.tiles![0]!, tileSize: p.tileSize!, maxzoom: p.maxzoom!, layerMaxzoom: p.layerMaxzoom!, attribution: p.attribution, ...p.recent };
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
  /** Size of the answer in bytes. */
  size(url: string): Promise<number>;
}
export interface RecentPick { imagery: RecentImagery; date: string }

/**
 * The newest picture of a place among satellites of one grade, or null. The 30 m satellites pass a place every few days
 * and answer an empty tile on the others, so the tile at the place is asked day by day, newest first.
 */
export async function newestPicture(candidates: readonly RecentImagery[], place: { lng: number; lat: number }, today: string, ports: RecentPorts): Promise<RecentPick | null> {
  const days = await Promise.all(candidates.map(async (imagery) => {
    const settled = shift(today, -imagery.settleDays);
    const dates = datesFrom(await ports.text(recentDatesUrl(imagery, today))).filter((date) => date <= settled);
    return dates.slice(0, imagery.lookbackDays || 1).map((date) => ({ imagery, date }));
  }));
  for (const pick of days.flat().sort((a, b) => b.date.localeCompare(a.date))) {
    if (!pick.imagery.lookbackDays) return pick;
    if ((await ports.size(recentTileUrl(pick.imagery, pick.date, place))) > pick.imagery.blankMaxBytes) return pick;
  }
  return null;
}

export const RECENT_LAYER = 'std-recent';

/** Source and layer for a pick. Put the layer under the style's first name, above the photo. */
export function recentLayer({ imagery, date }: RecentPick): { source: RasterSourceSpec; layer: { id: string; type: 'raster'; source: string; maxzoom: number } } {
  return {
    source: { type: 'raster', tiles: [imagery.tiles.replace('{DATE}', date)], tileSize: imagery.tileSize, maxzoom: imagery.maxzoom, attribution: imagery.attribution },
    layer: { id: RECENT_LAYER, type: 'raster', source: RECENT_LAYER, maxzoom: imagery.layerMaxzoom },
  };
}

/** What the screen must say while a daily picture is drawn. */
export const recentCaption = ({ imagery, date }: RecentPick): string => `촬영 ${date} · ${imagery.label}`;
