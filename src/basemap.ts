import { firstSymbolLayerId } from './anchors';
import type { DropReason, RasterLayerSpec, RasterSourceSpec, ResolvedStack } from './resolve-stack';
import type { Role } from './types';
import { DEFAULT_TONE, PHOTO_TONES, type PhotoTone } from './tone';

/**
 * One basemap for every app: which imagery is drawn at which zoom, under which tone, and what the vector map gives
 * up while it is. Pure: an app builds its style from `style()` and sends `states()` to the live map on a switch, so
 * both come from the same rule. Rules and numbers were measured on the Jarvis globe (master-jarvis #755, #783, #793, #824).
 */
/** `korea` is the satellite view with V-World's photo of Korea wherever that has one, from KOREA_FROM.alone on. */
export type BasemapView = 'dark' | 'satellite' | 'auto' | 'night' | 'korea';
export interface BasemapChoice {
  view: BasemapView;
  tone?: PhotoTone;
  /** In the automatic view: the zoom at which the photo begins to show and the zoom at which it is whole. AUTO_FADE unless given. */
  autoFade?: readonly [from: number, to: number];
  /** Show the Korean photo. Only pass true while koreaPhotoFits() says the whole view lies inside it. */
  korea?: boolean;
  /** Esri refused the key (askPhotoKey) or stopped answering (watchPhotos): draw what there would be without it, and say why. */
  photoStopped?: boolean;
  /** The daily picture on the map (recentLayer), or null: the vector map gives way to it as to any photo. */
  recent?: { layerMinzoom: number; layerMaxzoom: number } | null;
}

export const BASEMAP_IDS = {
  overview: 'std-overview', satellite: 'std-satellite', satelliteNear: 'std-satellite-near', korea: 'std-korea-satellite',
  night: 'std-night', relief: 'std-hillshade', reliefWater: 'std-relief-water', buildings: 'std-buildings-3d',
} as const;

/**
 * Esri World Imagery is two photo products in one pyramid: tiles to z10 are one, from z11 another. From one source
 * MapLibre fills a tile still loading with its parent, the other product, and paints rectangles of both. Each product
 * gets its own source, and the near one fades in above the zoom where a settled view already holds only near tiles.
 */
export const PHOTO_BANDS = { farTileMaxzoom: 10, nearTileMinzoom: 11, fade: [10.6, 11.2] } as const;
/**
 * In the automatic view the photo is whole from the first zoom on: sea, woods, sand and snow in their own colours on the globe the
 * reader opens (owner, 2026-12-25; until v0.7.4 it was dark to z10.6). Whatever an app draws differently on a photo begins at the
 * first of these two.
 */
export const AUTO_FADE = [0, 0] as const;
/** V-World's own tiles change photo and season with zoom: one photo inland from z11, and the next one from z15. Next to
 * Esri it may only stand where it stays one product. */
export const KOREA_FROM = { alone: 11, overEsri: 15 } as const;
/** Zooms over which it covers what lies under it: two photos of different days must not jump. */
const KOREA_FADE = 0.4;
/** Above the fade the far photo is only what a missing near tile shows; muted, it reads as haze and not as a patch. */
const FAR_BACKDROP = { saturation: -0.4, brightnessMax: 0.82 } as const;
/** Road lines are styled for the dark map; at full strength they are thick dark stripes on a photo. */
export const PHOTO_LINE_OPACITY = 0.35;
/** The wider line under a road, which gives it an edge on the dark map. On a photo the two add up to a dark stripe again. */
const isCasing = (layer: StyleLayer): boolean => /casing/.test(layer.id);
const BUILDINGS_FROM = 14;
const MAX_ZOOM = 24;
const ESRI_SOURCE = 'arcgis-world-imagery';

export interface StyleLayer {
  id: string; type: string; source?: string; 'source-layer'?: string; minzoom?: number; maxzoom?: number;
  layout?: Record<string, unknown>; paint?: Record<string, unknown>; [key: string]: unknown;
}
export interface BasemapStyle { sources: Record<string, unknown>; layers: StyleLayer[]; [key: string]: unknown }

/** What one layer is under a choice. `paint` holds only the properties the basemap rule owns. */
export interface LayerState { id: string; visibility: 'visible' | 'none'; minzoom: number; maxzoom: number; paint: Record<string, unknown> }

/** The part of a MapLibre map a switch needs. */
export interface BasemapMap {
  setLayoutProperty(id: string, name: string, value: unknown): unknown;
  setPaintProperty(id: string, name: string, value: unknown): unknown;
  setLayerZoomRange(id: string, minzoom: number, maxzoom: number): unknown;
}

export interface Basemap {
  style(choice: BasemapChoice): BasemapStyle;
  states(choice: BasemapChoice): LayerState[];
  /** Zoom ranges in which a photo covers the map. */
  photoZooms(choice: BasemapChoice): ZoomRange[];
  /** A paint value for the app's own layers: `photo` at the zooms a photo covers, `map` at the others. */
  overPhoto<T>(choice: BasemapChoice, values: { map: T; photo: T }): T | unknown[];
}

export type ZoomRange = readonly [from: number, to: number];

/** What is left of a layer's zooms once the photos are taken out. A layer holds one range, so with a photo in the middle
 * (a daily picture on the dark map) the part nearer the ground gives way with it: nothing may stand on a photo. */
function outside(range: ZoomRange, photos: readonly ZoomRange[]): ZoomRange | null {
  let [from, to] = range;
  for (const [start, end] of photos) {
    if (start <= from) from = Math.max(from, end);
    else to = Math.min(to, start);
  }
  return from < to ? [from, to] : null;
}

function stepped<T>(photos: readonly ZoomRange[], map: T, photo: T): T | unknown[] {
  const [first] = photos;
  if (!first) return map;
  if (photos.length === 1 && first[0] <= 0 && first[1] >= MAX_ZOOM) return photo;
  return ['step', ['zoom'], map, ...photos.flatMap(([from, to]) => [from, photo, ...(to < MAX_ZOOM ? [to, map] : [])])];
}

function merged(ranges: readonly ZoomRange[]): ZoomRange[] {
  const out: ZoomRange[] = [];
  for (const range of [...ranges].sort((a, b) => a[0] - b[0])) {
    const last = out.at(-1);
    if (last && range[0] <= last[1]) out[out.length - 1] = [last[0], Math.max(last[1], range[1])];
    else out.push(range);
  }
  return out;
}

/** Rises from 0 to 1 between two zooms. */
const ramp = ([from, to]: ZoomRange): unknown[] => ['interpolate', ['linear'], ['zoom'], from, 0, to, 1];
const rampAt = ([from, to]: ZoomRange, zoom: number): number => Math.min(1, Math.max(0, (zoom - from) / (to - from)));
/** The lower of two rises at every zoom, so that what follows both is never ahead of either. */
function lowerRamp(a: ZoomRange, b: ZoomRange): unknown[] {
  if (a[0] >= b[1]) return ramp(a);
  if (b[0] >= a[1]) return ramp(b);
  const stops = [...new Set([...a, ...b])].sort((x, y) => x - y);
  return ['interpolate', ['linear'], ['zoom'], ...stops.flatMap((zoom) => [zoom, Math.min(rampAt(a, zoom), rampAt(b, zoom))])];
}

const rangeOf = (layer: { minzoom?: number; maxzoom?: number }): ZoomRange => [layer.minzoom ?? 0, layer.maxzoom ?? MAX_ZOOM];
const isRoadLine = (layer: StyleLayer): boolean =>
  layer.type === 'line' && (layer['source-layer'] === 'transportation' || layer['source-layer'] === 'aeroway');

function buildingLayer(layers: readonly StyleLayer[]): StyleLayer | null {
  const template = layers.find((l) => l['source-layer'] === 'building' && l.source);
  if (!template?.source) return null;
  const metres = (name: string): unknown[] => ['coalesce', ['get', name], 0];
  return {
    id: BASEMAP_IDS.buildings, type: 'fill-extrusion', source: template.source, 'source-layer': 'building', minzoom: BUILDINGS_FROM,
    filter: ['!=', ['get', 'hide_3d'], true],
    paint: {
      'fill-extrusion-color': ['interpolate', ['linear'], metres('render_height'), 0, '#262b31', 60, '#3b434d', 150, '#56616e'],
      'fill-extrusion-height': metres('render_height'),
      'fill-extrusion-base': metres('render_min_height'),
      'fill-extrusion-opacity': 0.9,
    },
  };
}

const RELIEF_PAINT = {
  'hillshade-exaggeration': 0.45, 'hillshade-illumination-direction': 315,
  'hillshade-shadow-color': '#000000', 'hillshade-highlight-color': '#59626d', 'hillshade-accent-color': '#15181c',
};

/**
 * The elevation tiles hold the sea floor too, and shaded it reads as land. The map's own water is drawn once more over the
 * shade, so the shade ends exactly at the drawn shore. Cutting by height would flatten the land that lies below the sea.
 */
function waterOverRelief(layers: readonly StyleLayer[]): StyleLayer[] {
  return layers.filter((l) => l.type === 'fill' && l['source-layer'] === 'water').map((l) => ({ ...l, id: `${BASEMAP_IDS.reliefWater}-${l.id}` }));
}

/** `base` is the fetched vector style, already in the app's own colours and names. */
export function createBasemap(base: BasemapStyle, stack: ResolvedStack, extras: { relief?: boolean; buildings?: boolean } = {}): Basemap {
  const raster = (id: string): RasterLayerSpec | undefined => stack.layers.find((l) => l.id === id);
  const esri = raster(BASEMAP_IDS.satellite);
  const korea = raster(BASEMAP_IDS.korea);
  const overview = raster(BASEMAP_IDS.overview);
  const night = raster(BASEMAP_IDS.night);

  const sources: Record<string, unknown> = { ...base.sources };
  const imagery: StyleLayer[] = [];
  const add = (layer: RasterLayerSpec, source: RasterSourceSpec): void => {
    sources[layer.source] = source;
    imagery.push(layer as unknown as StyleLayer);
  };
  const sourceOf = (layer: RasterLayerSpec): RasterSourceSpec => stack.sources[layer.source]!;

  const anchor = firstSymbolLayerId(base.layers);
  const at = anchor === null ? base.layers.length : base.layers.findIndex((l) => l.id === anchor);
  const above = base.layers.slice(at);

  const relief: StyleLayer[] = [];
  const dem = stack.terrain ? stack.sources[stack.terrain.source] : undefined;
  if (extras.relief !== false && stack.terrain && dem) {
    const source = `${stack.terrain.source}-shade`;
    sources[source] = dem;
    relief.push({ id: BASEMAP_IDS.relief, type: 'hillshade', source, paint: RELIEF_PAINT }, ...waterOverRelief(base.layers.slice(0, at)));
  }
  if (overview) add(overview, sourceOf(overview));
  if (esri) {
    add(esri, { ...sourceOf(esri), maxzoom: PHOTO_BANDS.farTileMaxzoom });
    add({ ...esri, id: BASEMAP_IDS.satelliteNear, source: `${esri.source}-near` }, { ...sourceOf(esri), minzoom: PHOTO_BANDS.nearTileMinzoom });
  }
  if (korea) add(korea, sourceOf(korea));
  if (night) add(night, sourceOf(night));

  const buildings = extras.buildings === false ? null : buildingLayer(base.layers);
  // Above the last road, or the road would show through the walls; under the names that follow.
  const afterRoads = above.reduce((found, l, i) => (isRoadLine(l) ? i + 1 : found), 0);
  const nameAfterRoads = above.findIndex((l, i) => i >= afterRoads && l.type === 'symbol');
  const standAt = nameAfterRoads < 0 ? above.length : nameAfterRoads;
  const layers = [...base.layers.slice(0, at), ...relief, ...imagery, ...above.slice(0, standAt), ...(buildings ? [buildings] : []), ...above.slice(standAt)];

  const answers = (choice: BasemapChoice): boolean => Boolean(esri) && !choice.photoStopped;
  const showsKorea = (choice: BasemapChoice): boolean => choice.view === 'korea' || (showsPhoto(choice) && Boolean(choice.korea));
  const koreaFrom = (choice: BasemapChoice): number => (choice.view !== 'korea' && answers(choice) ? KOREA_FROM.overEsri : KOREA_FROM.alone);
  const fadeOf = (choice: BasemapChoice): ZoomRange => {
    const fade = choice.autoFade ?? AUTO_FADE;
    if (choice.autoFade && !(fade[0] < fade[1])) throw new Error(`globe-kit: autoFade must rise from one zoom to a higher one: ${fade.join(', ')}`);
    return fade;
  };
  const showsPhoto = (choice: BasemapChoice): boolean => choice.view === 'satellite' || choice.view === 'auto' || choice.view === 'korea';

  const ownPhotoZooms = (choice: BasemapChoice): ZoomRange[] => {
    if (choice.view === 'night') return night ? [rangeOf(night)] : [];
    if (!showsPhoto(choice)) return [];
    const from = choice.view === 'auto' ? fadeOf(choice)[0] : 0;
    if (answers(choice)) return [[from, MAX_ZOOM]];
    return [
      ...(choice.view !== 'auto' && overview ? [rangeOf(overview)] : []),
      ...(showsKorea(choice) && korea ? [[Math.max(from, koreaFrom(choice)), MAX_ZOOM] as const] : []),
    ];
  };

  const photoZooms = (choice: BasemapChoice): ZoomRange[] =>
    merged([...ownPhotoZooms(choice), ...(choice.recent ? [[choice.recent.layerMinzoom, choice.recent.layerMaxzoom] as const] : [])]);

  const states = (choice: BasemapChoice): LayerState[] => {
    const photos = photoZooms(choice);
    const tone = PHOTO_TONES[choice.tone ?? DEFAULT_TONE];
    const isAuto = choice.view === 'auto';
    const out: LayerState[] = [];
    const put = (id: string, isOn: boolean, [minzoom, maxzoom]: ZoomRange, paint: Record<string, unknown> = {}): void => {
      out.push({ id, visibility: isOn ? 'visible' : 'none', minzoom, maxzoom, paint });
    };
    const putOutsidePhotos = (layer: StyleLayer): void => {
      const left = outside(rangeOf(layer), photos);
      const wasOn = (layer.layout?.visibility ?? 'visible') !== 'none';
      put(layer.id, wasOn && left !== null, left ?? rangeOf(layer));
    };
    const toned = { 'raster-saturation': tone.saturation, 'raster-brightness-max': tone.brightnessMax };
    const fade = fadeOf(choice);

    if (overview) put(overview.id, showsPhoto(choice) && !isAuto && !answers(choice), rangeOf(overview), toned);
    if (esri) {
      const [open, whole] = PHOTO_BANDS.fade;
      const backdrop = (name: 'saturation' | 'brightnessMax'): unknown[] =>
        ['interpolate', ['linear'], ['zoom'], open, tone[name], whole, Math.min(tone[name], FAR_BACKDROP[name])];
      const from = isAuto ? fade[0] : 0;
      const isFading = isAuto && fade[1] > 0;
      // A layer below its minzoom asks for no tiles, so an app with an autoFade spends none of the allowance from afar.
      put(esri.id, showsPhoto(choice) && answers(choice), [from, MAX_ZOOM], {
        'raster-opacity': isFading ? ramp(fade) : 1, 'raster-saturation': backdrop('saturation'), 'raster-brightness-max': backdrop('brightnessMax'),
      });
      put(BASEMAP_IDS.satelliteNear, showsPhoto(choice) && answers(choice), [Math.max(from, open), MAX_ZOOM], {
        'raster-opacity': isFading ? lowerRamp(fade, [open, whole]) : ramp([open, whole]), ...toned,
      });
    }
    // V-World's terms forbid changing its content, so its photo is drawn as served, without a tone. It only comes in softly.
    if (korea) {
      const starts = Math.max(koreaFrom(choice), isAuto ? fade[0] : 0);
      put(korea.id, showsKorea(choice), [starts, MAX_ZOOM], { 'raster-opacity': ramp([starts, starts + KOREA_FADE]) });
    }
    if (night) put(night.id, choice.view === 'night', rangeOf(night));

    for (const layer of above) {
      if (layer.type === 'fill' || layer.type === 'fill-extrusion') putOutsidePhotos(layer);
      else if (isRoadLine(layer)) {
        const own = layer.paint?.['line-opacity'] ?? 1;
        // An expression cannot sit inside a zoom step, so a road with one of its own keeps it.
        if (typeof own !== 'number') continue;
        const opacity = stepped(photos, own, isCasing(layer) ? 0 : Math.min(own, PHOTO_LINE_OPACITY));
        put(layer.id, (layer.layout?.visibility ?? 'visible') !== 'none', rangeOf(layer), { 'line-opacity': opacity });
      }
    }
    relief.forEach(putOutsidePhotos);
    // A photo already shows every building, leaning; boxes over it read doubled (owner, master-jarvis #793).
    if (buildings) putOutsidePhotos(buildings);
    return out;
  };

  return {
    states,
    photoZooms,
    overPhoto: (choice, { map, photo }) => stepped(photoZooms(choice), map, photo),
    style(choice) {
      const byId = new Map(states(choice).map((s) => [s.id, s]));
      return {
        ...base,
        sources,
        layers: layers.map((layer) => {
          const s = byId.get(layer.id);
          if (!s) return layer;
          return { ...layer, minzoom: s.minzoom, maxzoom: s.maxzoom, layout: { ...layer.layout, visibility: s.visibility }, paint: { ...layer.paint, ...s.paint } };
        }),
      };
    },
  };
}

/** Sends a choice to the live map. The style must have come from the same basemap. */
export function applyBasemap(map: BasemapMap, states: readonly LayerState[]): void {
  for (const s of states) {
    for (const [name, value] of Object.entries(s.paint)) map.setPaintProperty(s.id, name, value);
    map.setLayerZoomRange(s.id, s.minzoom, s.maxzoom);
    map.setLayoutProperty(s.id, 'visibility', s.visibility);
  }
}

export const PHOTO_STOPPED_NOTE = '위성 사진이 오지 않아 다른 지도로 보여 줍니다. 이번 달 무료 한도를 다 썼을 수 있습니다.';
export const PHOTO_REFUSED_NOTE = '위성 사진을 쓸 수 없어 다른 지도로 보여 줍니다. 키가 만료됐거나 이 주소에서 쓸 수 없는 키입니다.';

export type PhotoKeyAnswer = 'accepted' | 'refused' | 'unreachable';
const PHOTO_STYLE_URL = 'https://basemapstyles-api.arcgis.com/arcgis/rest/services/styles/v2/styles/arcgis/imagery';

/**
 * Asks Esri whether this key may be used from this address. Ask before the first photo: the tile service serves anything
 * shaped like a key, expired or not, and only the style service in front of it checks expiry and allowed addresses. A
 * refused key must not draw photos, though the tiles would come. `unreachable` says nothing about the key.
 */
export async function askPhotoKey(key: string, request: (url: string) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }> = (url) => fetch(url)): Promise<PhotoKeyAnswer> {
  try {
    const answer = await request(`${PHOTO_STYLE_URL}?token=${encodeURIComponent(key)}`);
    if (answer.status >= 500) return 'unreachable';
    if (!answer.ok) return 'refused';
    // Esri also refuses with HTTP 200 and an error in the body.
    return (await answer.json() as { error?: unknown }).error ? 'refused' : 'accepted';
  } catch {
    return 'unreachable';
  }
}
/** Failures in a row, with no photo tile in between. A single lost tile is not a stop. */
export const PHOTO_FAILURES_TO_STOP = 6;

export interface PhotoEvent { sourceId?: string; tile?: unknown }
export interface PhotoEvents {
  on(type: 'error' | 'sourcedata', listener: (event: PhotoEvent) => void): unknown;
  off(type: 'error' | 'sourcedata', listener: (event: PhotoEvent) => void): unknown;
}

/**
 * Calls `onStop` once when photos stop coming while the map is open. The tile service refuses with HTTP 200 and an error
 * text, so the only sign in a browser is a tile that is not an image. A bad key is askPhotoKey's to find, not this one's.
 */
export function watchPhotos(map: PhotoEvents, onStop: () => void): () => void {
  const isEsri = (event: PhotoEvent): boolean => Boolean(event.sourceId?.startsWith(ESRI_SOURCE));
  let failures = 0;
  const failed = (event: PhotoEvent): void => {
    if (!isEsri(event)) return;
    failures += 1;
    if (failures < PHOTO_FAILURES_TO_STOP) return;
    stop();
    onStop();
  };
  const loaded = (event: PhotoEvent): void => { if (event.tile && isEsri(event)) failures = 0; };
  const stop = (): void => { map.off('error', failed); map.off('sourcedata', loaded); };
  map.on('error', failed);
  map.on('sourcedata', loaded);
  return stop;
}

/** Whether the whole view lies inside the Korean photo; a view across its edge would show two maps side by side. */
export function koreaPhotoFits(stack: ResolvedStack, view: { west: number; south: number; east: number; north: number }): boolean {
  const layer = stack.layers.find((l) => l.id === BASEMAP_IDS.korea);
  const bounds = layer && stack.sources[layer.source]?.bounds;
  return Boolean(bounds && view.west >= bounds[0] && view.south >= bounds[1] && view.east <= bounds[2] && view.north <= bounds[3]);
}

const FEATURE: Record<Role, string> = {
  basemap: '지도', overview: '먼 위성 사진', satellite: '위성 사진', night: '야간 영상', 'korea-satellite': '한국 상세 사진',
  'korea-labels': '한국 상세 이름', terrain: '지형 음영', recent: '최근 위성',
};
const REASON: Record<DropReason, string> = {
  'missing-key': '키 없음', 'consent-required': '서면 동의 필요', 'usage-not-allowed': '용도 밖', 'exposure-not-allowed': '공개 범위 밖',
  platform: '이 기기 제외', 'denied-host': '금지 호스트',
};

/** One line per missing feature, so a viewer reads why there is no satellite photo. */
export function droppedNotes(stack: Pick<ResolvedStack, 'dropped'>): string[] {
  return [...new Set(stack.dropped.map(({ role, reason }) => `${FEATURE[role]}: ${REASON[reason]}`))];
}
