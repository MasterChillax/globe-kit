import { wrapLng } from './longitude';
/**
 * The day a satellite photo was taken. Esri writes it down for every place and level (the Citations layer of World Imagery)
 * and answers without a key. Only the date is asked here, never a tile.
 */
const CITATIONS_URL = 'https://services.arcgisonline.com/arcgis/rest/services/World_Imagery/MapServer/4/query';
/** Up to this level the photo is one worldwide mosaic without a date. */
export const UNDATED_LEVELS = 11;
const LAST_LEVEL = 18;
const TILE_SIZE = 256;

export interface PhotoDate { date: string; source: string; metres: number }

/** The level of the tiles MapLibre draws at this zoom: it rounds, and 256-pixel tiles lie one level deeper. */
export const photoLevel = (zoom: number): number => Math.min(LAST_LEVEL, Math.round(zoom + Math.log2(512 / TILE_SIZE)));

export function photoDateUrl(place: { lng: number; lat: number }): string {
  const lng = ((((place.lng + 180) % 360) + 360) % 360) - 180;
  const query = new URLSearchParams({
    geometry: `${lng.toFixed(4)},${place.lat.toFixed(4)}`, geometryType: 'esriGeometryPoint', inSR: '4326', spatialRel: 'esriSpatialRelIntersects',
    outFields: 'SRC_DATE,SRC_RES,NICE_DESC,MinMapLevel,MaxMapLevel', returnGeometry: 'false', f: 'json',
  });
  return `${CITATIONS_URL}?${query}`;
}

interface Citation { SRC_DATE: number | null; SRC_RES: number | null; NICE_DESC: string | null; MinMapLevel: number; MaxMapLevel: number }
export type Citations = readonly Citation[];
export function citationsFrom(answer: unknown): Citations {
  const { features, error } = answer as { features?: { attributes: Citation }[]; error?: { message?: string } };
  // Esri also refuses with HTTP 200 and an error in the body.
  if (!features) throw new Error(error?.message ?? 'no citations in the answer');
  return features.map(({ attributes }) => attributes);
}

/** The photo drawn at a level: the sharpest of those that name it. Null when it has no date. */
export function photoDateAt(citations: Citations, level: number): PhotoDate | null {
  const [drawn] = citations.filter((c) => c.MinMapLevel <= level && level <= c.MaxMapLevel).sort((a, b) => (a.SRC_RES ?? Infinity) - (b.SRC_RES ?? Infinity));
  const day = /^(\d{4})(\d{2})(\d{2})$/.exec(String(drawn?.SRC_DATE ?? ''));
  return drawn && day ? { date: `${day[1]}-${day[2]}-${day[3]}`, source: drawn.NICE_DESC ?? '', metres: drawn.SRC_RES ?? 0 } : null;
}

export const PHOTO_DATE_UNKNOWN = '위성 사진: 찍은 날 모름';
export const photoDateCaption = (found: PhotoDate | null): string => (found ? `위성 사진 촬영 ${found.date}${found.source && ` · ${found.source}`}` : PHOTO_DATE_UNKNOWN);

export interface PhotoDateMap {
  getCenter(): { lng: number; lat: number };
  getZoom(): number;
  on(type: 'moveend', listener: () => void): unknown;
  off(type: 'moveend', listener: () => void): unknown;
}
export interface PhotoDateOptions {
  /** For the corner of the map. Empty while the answer is on its way. */
  onChange: (caption: string) => void;
  request?: (url: string) => Promise<unknown>;
  waitMs?: number;
}
/** One photo covers some kilometres: a map that is moved a little keeps its date. */
const STEP_DEG = 0.02;
const WAIT_MS = 700;
const KEPT_PLACES = 200;
const ask = async (url: string): Promise<unknown> => {
  const answer = await fetch(url);
  if (!answer.ok) throw new Error(`HTTP ${answer.status}`);
  return answer.json();
};

/**
 * Tells the date of the photo in the middle of the map until it is stopped. Run it only while a satellite photo is drawn.
 * It asks once for a place, when the map has come to rest, and not at all where the photo has no date.
 */
export function startPhotoDate(map: PhotoDateMap, { onChange, request = ask, waitMs = WAIT_MS }: PhotoDateOptions): { stop(): void } {
  const known = new Map<string, Citations>();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let turn = 0;
  const look = (): void => {
    clearTimeout(timer);
    const mine = ++turn;
    const level = photoLevel(map.getZoom());
    if (level <= UNDATED_LEVELS) return onChange(PHOTO_DATE_UNKNOWN);
    const { lng, lat } = map.getCenter();
    const place = { lng: Math.round(wrapLng(lng) / STEP_DEG) * STEP_DEG, lat: Math.round(lat / STEP_DEG) * STEP_DEG };
    const key = `${place.lng.toFixed(2)} ${place.lat.toFixed(2)}`;
    const found = known.get(key);
    if (found) return onChange(photoDateCaption(photoDateAt(found, level)));
    onChange('');
    timer = setTimeout(() => {
      request(photoDateUrl(place)).then(citationsFrom).then((citations) => {
        if (known.size >= KEPT_PLACES) known.clear();
        known.set(key, citations);
        if (mine === turn) onChange(photoDateCaption(photoDateAt(citations, level)));
      }).catch(() => {
        // No answer is not kept, so the next move asks again.
        if (mine === turn) onChange(PHOTO_DATE_UNKNOWN);
      });
    }, waitMs);
  };
  map.on('moveend', look);
  look();
  return { stop() { turn += 1; clearTimeout(timer); map.off('moveend', look); } };
}
