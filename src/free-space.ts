/**
 * The map lies under its panels: a list of filters on the left, a card on the right, a sheet from below on a phone. The
 * globe belongs into the middle of what is left free, whole, and whatever the map goes to must not end up behind a panel.
 */

export interface Edges { top: number; right: number; bottom: number; left: number }
export interface Size { width: number; height: number }

/** MapLibre's default field of view is 36.87 degrees, so the camera stands one and a half map heights from the middle. */
const CAMERA_HEIGHTS = 1.5;
const WORLD_PX = 512;
const RAD = Math.PI / 180;
/** The flat map ends here, and MapLibre's camera goes no nearer to a pole: the zoom of a globe seen from the pole itself would be -51. */
const LAST_LATITUDE = 85.051129;
const onMap = (latitude: number): number => Math.max(-LAST_LATITUDE, Math.min(LAST_LATITUDE, latitude));
/** Air between the globe, or what the map goes to, and a panel. */
const AIR_PX = 16;
/** Where panels cover nearly everything, this share of the map still counts as free, or the camera would have nowhere to look. */
const LEAST_FREE = 0.3;

/** A globe smaller than this across is not worth making room for: then a panel lies over it. */
const LEAST_GLOBE_PX = 200;
/** As getBoundingClientRect() gives it. */
export interface Box { left: number; top: number; right: number; bottom: number }
/**
 * What panels cover, for freePadding() and FreeCamera.cover(). Each panel takes the side that leaves the map most room: a
 * list on a wide map its left, the same list across a narrow one its top or bottom. A panel that would leave next to nothing
 * whichever side it took counts as lying over the map: the globe stays behind it rather than being pushed out of sight.
 */
export function coveredBy(map: Box, panels: readonly Box[]): Edges {
  const [width, height] = [map.right - map.left, map.bottom - map.top];
  let edges: Edges = { top: 0, right: 0, bottom: 0, left: 0 };
  // The globe is round: what counts is the circle that fits, not the area. Between equals a panel takes a side, not the top.
  const rank = (e: Edges): [circle: number, side: number, area: number] => {
    const [w, h] = [width - e.left - e.right, height - e.top - e.bottom];
    return [Math.min(w, h), Number(e.top === edges.top && e.bottom === edges.bottom), w * h];
  };
  const area = (p: Box): number => (p.right - p.left) * (p.bottom - p.top);
  for (const p of [...panels].sort((a, b) => area(b) - area(a))) {
    const isOver = p.left < map.right - edges.right && p.right > map.left + edges.left && p.top < map.bottom - edges.bottom && p.bottom > map.top + edges.top;
    if (!isOver) continue;
    const sides: Edges[] = [
      { ...edges, left: Math.max(edges.left, p.right - map.left) }, { ...edges, right: Math.max(edges.right, map.right - p.left) },
      { ...edges, top: Math.max(edges.top, p.bottom - map.top) }, { ...edges, bottom: Math.max(edges.bottom, map.bottom - p.top) },
    ];
    const [best] = sides.map((e) => [rank(e), e] as const).filter(([[circle]]) => circle >= LEAST_GLOBE_PX).sort(([a], [b]) => b[0] - a[0] || b[1] - a[1] || b[2] - a[2]);
    if (best) edges = best[1];
  }
  return edges;
}

/** The padding that keeps the camera on the free part of the map. Give what the panels really cover, in pixels. */
export function freePadding({ width, height }: Size, covered: Partial<Edges>, air = AIR_PX): Edges {
  const side = (from: number, to: number, whole: number): [number, number] => {
    const [a, b] = [Math.max(0, from), Math.max(0, to)].map((px) => px + air) as [number, number];
    const most = whole * (1 - LEAST_FREE);
    const shrink = a + b > most ? most / (a + b) : 1;
    return [a * shrink, b * shrink];
  };
  const [left, right] = side(covered.left ?? 0, covered.right ?? 0, width);
  const [top, bottom] = side(covered.top ?? 0, covered.bottom ?? 0, height);
  return { top, right, bottom, left };
}

/** How the globe lies on the screen round the point the camera looks at, in pixels, y downward. `radius` is that of the globe itself. */
function outline(radius: number, height: number, pitch: number): { halfWidth: number; top: number; bottom: number } {
  const camera = CAMERA_HEIGHTS * height;
  const tilt = pitch * RAD;
  // The middle of the globe lies under the point looked at, and with a tilted camera below it on the screen as well.
  const ahead = camera + radius * Math.cos(tilt);
  const below = radius * Math.sin(tilt);
  const middle = Math.atan2(below, ahead);
  const seen = Math.asin(radius / Math.hypot(ahead, below));
  return { halfWidth: (camera * radius) / Math.sqrt(ahead ** 2 - radius ** 2), top: camera * Math.tan(middle - seen), bottom: camera * Math.tan(middle + seen) };
}

/** The camera that shows the whole globe in the middle of the free part. With a tilt the padding also makes up for the globe hanging down. */
export function wholeGlobe(size: Size, padding: Edges, { latitude = 0, pitch = 0 }: { latitude?: number; pitch?: number } = {}): { zoom: number; padding: Edges } {
  const free = { width: size.width - padding.left - padding.right, height: size.height - padding.top - padding.bottom };
  const fits = (radius: number): boolean => {
    const { halfWidth, top, bottom } = outline(radius, size.height, pitch);
    return 2 * halfWidth <= free.width && bottom - top <= free.height;
  };
  let [small, big] = [0, size.height];
  while (fits(big)) big *= 2;
  for (let i = 0; i < 40; i++) {
    const radius = (small + big) / 2;
    if (fits(radius)) small = radius;
    else big = radius;
  }
  const { top, bottom } = outline(small, size.height, pitch);
  // Padding moves the middle by half of what is added.
  return { zoom: Math.log2((2 * Math.PI * small * Math.cos(onMap(latitude) * RAD)) / WORLD_PX), padding: { ...padding, bottom: padding.bottom + (top + bottom) } };
}

type Place = readonly [lon: number, lat: number];
/** A place seen by the camera over `center`, in pixels from the point looked at: on the globe and on the flat map. */
function seen([lon, lat]: Place, center: Place, radius: number, camera: number, pitch: number, bearing: number): [number, number][] {
  const [east, north, lat0] = [(lon - center[0]) * RAD, lat * RAD, center[1] * RAD];
  const mercator = (phi: number): number => Math.asinh(Math.tan(onMap(phi / RAD) * RAD));
  const cos0 = Math.cos(lat0);
  const onGlobe = [Math.cos(north) * Math.sin(east), cos0 * Math.sin(north) - Math.sin(lat0) * Math.cos(north) * Math.cos(east), Math.sin(lat0) * Math.sin(north) + cos0 * Math.cos(north) * Math.cos(east) - 1] as const;
  const onFlat = [east * cos0, (mercator(north) - mercator(lat0)) * cos0, 0] as const;
  const [turn, tilt] = [bearing * RAD, pitch * RAD];
  return [onGlobe, onFlat].map(([x, y, up]) => {
    const [right, ahead, high] = [(x * Math.cos(turn) - y * Math.sin(turn)) * radius, (x * Math.sin(turn) + y * Math.cos(turn)) * radius, up * radius];
    const depth = camera + ahead * Math.sin(tilt) - high * Math.cos(tilt);
    return depth <= 0 ? [Infinity, Infinity] : [(camera * right) / depth, (-camera * (ahead * Math.cos(tilt) + high * Math.sin(tilt))) / depth];
  });
}

/**
 * The camera that shows a group of places in the free part. MapLibre's own fitBounds() is a guess on the globe: the near
 * edge of a group came to lie behind a panel. Between the globe and the flat map, both are made to fit. Take the padding with it:
 * where only the whole globe will do, it makes up for a tilted globe hanging down.
 */
export function fitPlaces(size: Size, padding: Edges, [west, south, east, north]: readonly [number, number, number, number], { pitch = 0, bearing = 0, maxZoom = 12 } = {}): { center: { lng: number; lat: number }; zoom: number; padding: Edges } {
  const width = east < west ? east + 360 - west : east - west;
  const center: Place = [west + width / 2, onMap((south + north) / 2)];
  const steps = [0, 0.25, 0.5, 0.75, 1];
  const edge: Place[] = steps.flatMap((k) => [[west + k * width, south], [west + k * width, north], [west, south + k * (north - south)], [west + width, south + k * (north - south)]] as const);
  const [halfWidth, halfHeight] = [(size.width - padding.left - padding.right) / 2, (size.height - padding.top - padding.bottom) / 2];
  const radiusAt = (zoom: number): number => (WORLD_PX * 2 ** zoom) / (2 * Math.PI * Math.cos(center[1] * RAD));
  const fits = (zoom: number): boolean => edge.every((place) => seen(place, center, radiusAt(zoom), CAMERA_HEIGHTS * size.height, pitch, bearing).every(([x, y]) => Math.abs(x) <= halfWidth && Math.abs(y) <= halfHeight));
  // A group that reaches round the globe cannot be seen from one side: then the whole globe has to do.
  const whole = wholeGlobe(size, padding, { latitude: center[1], pitch });
  const isGroup = width < 140 && north - south < 140 && fits(Math.min(whole.zoom, maxZoom));
  let small = whole.zoom;
  if (isGroup) {
    let big = maxZoom;
    if (fits(big)) small = big;
    else for (let i = 0; i < 40; i++) {
      const zoom = (small + big) / 2;
      if (fits(zoom)) small = zoom;
      else big = zoom;
    }
  }
  return { center: { lng: ((center[0] + 540) % 360) - 180, lat: center[1] }, zoom: Math.min(small, maxZoom), padding: isGroup ? padding : whole.padding };
}

/** The part of a MapLibre map the camera needs. */
export interface CameraMap {
  getContainer(): { clientWidth: number; clientHeight: number };
  getCenter(): { lng: number; lat: number };
  getZoom(): number;
  getPitch(): number;
  getBearing(): number;
  /** Whether a move of the camera is on its way: a MapLibre map has it. Without it a second change during a glide leaves the globe where it is. */
  isEasing?(): boolean;
  easeTo(options: Record<string, unknown>): unknown;
  flyTo(options: Record<string, unknown>): unknown;
  on(type: 'resize', listener: () => void): unknown;
  off(type: 'resize', listener: () => void): unknown;
}
export interface FreeCamera {
  /** A panel opened, closed or changed its width: the globe glides into the new middle. Call it with every change. */
  cover(covered: Partial<Edges>): void;
  /** The whole globe over a place: the first view, and "back to the start". */
  home(center: { lng: number; lat: number }, options?: { pitch?: number; duration?: number }): void;
  /** To a place that was searched for or picked, in the middle of the free part. */
  go(center: { lng: number; lat: number }, zoom: number, options?: { pitch?: number; duration?: number }): void;
  /** To a group of places, all of them in the free part. West, south, east, north. */
  fit(bounds: readonly [number, number, number, number], options?: { maxZoom?: number; duration?: number }): void;
  stop(): void;
}
const GLIDE_MS = 600;
/** So near to the zoom of the whole globe the reader is looking at the whole globe. */
const WHOLE_WITHIN = 0.15;

/**
 * Keeps the camera of a map on its free part. Every move goes through here: a `padding` of an app's own easeTo() would take
 * the place of this one, and MapLibre's fitBounds() misses on the globe. A reader who asked for less motion gets the end at once,
 * which MapLibre sees to.
 */
export function freeCamera(map: CameraMap, covered: Partial<Edges> = {}): FreeCamera {
  let now = covered;
  let fitted: number | null = null;
  /** The last move was to the whole globe: until it is there the zoom says nothing of what the reader looks at. */
  let isGoingWhole = false;
  /** What was asked of a map without a size, such as one in a closed tab: done when it has one. */
  let waiting: (() => void) | null = null;
  const size = (): Size => { const { clientWidth: width, clientHeight: height } = map.getContainer(); return { width, height }; };
  const whole = (latitude: number, pitch: number) => wholeGlobe(size(), freePadding(size(), now), { latitude, pitch });
  const hasSize = (): boolean => { const { width, height } = size(); return width > 0 && height > 0; };
  const settle = (duration: number): void => {
    if (!hasSize()) return;
    const center = map.getCenter();
    const pitch = map.getPitch();
    const isWhole = fitted !== null && (map.getZoom() <= fitted + WHOLE_WITHIN || (isGoingWhole && map.isEasing?.() === true));
    const next = whole(center.lat, pitch);
    if (isWhole) fitted = next.zoom;
    isGoingWhole = isWhole;
    map.easeTo(isWhole ? { ...next, center, duration } : { padding: freePadding(size(), now), duration });
  };
  const resized = (): void => {
    if (!hasSize()) return;
    const asked = waiting;
    waiting = null;
    if (asked) asked();
    else settle(0);
  };
  map.on('resize', resized);
  const camera: FreeCamera = {
    cover(next) {
      now = next;
      settle(GLIDE_MS);
    },
    home(center, { pitch = 0, duration = GLIDE_MS } = {}) {
      waiting = hasSize() ? null : () => camera.home(center, { pitch, duration: 0 });
      if (waiting) return;
      const next = whole(center.lat, pitch);
      fitted = next.zoom;
      isGoingWhole = true;
      map.easeTo({ ...next, center, pitch, bearing: 0, duration });
    },
    go(center, zoom, { pitch = map.getPitch(), duration } = {}) {
      waiting = null;
      isGoingWhole = false;
      map.flyTo({ center, zoom, pitch, padding: freePadding(size(), now), ...(duration !== undefined && { duration }) });
    },
    fit(bounds, { maxZoom = 12, duration } = {}) {
      waiting = hasSize() ? null : () => camera.fit(bounds, { maxZoom, duration: 0 });
      if (waiting) return;
      isGoingWhole = false;
      const padding = freePadding(size(), now);
      map.flyTo({ ...fitPlaces(size(), padding, bounds, { pitch: map.getPitch(), bearing: map.getBearing(), maxZoom }), ...(duration !== undefined && { duration }) });
    },
    stop: () => { map.off('resize', resized); },
  };
  return camera;
}