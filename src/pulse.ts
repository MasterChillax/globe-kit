import { instancedLayer, rgb, type GlMap, type InstancedLayer } from './instanced-layer';
import { MAIN_COLOR } from './look';

/** Calm waves that run out from places and fade. All of them are one draw of the graphics card. */

export interface PulseSpot {
  lon: number;
  lat: number;
  /** #rrggbb. The main colour unless an app says otherwise, such as red for a danger. */
  color?: string;
  /** The radius in pixels of the mark the waves leave, so that they never cover a number inside it. */
  from?: number;
}
/** The part of a MapLibre map the waves need. */
export interface PulseMap extends GlMap {
  addLayer(layer: InstancedLayer, before?: string): unknown;
  removeLayer(id: string): unknown;
  getLayer(id: string): unknown;
  getStyle(): unknown;
  getZoom(): number;
  getContainer(): { clientWidth: number; getBoundingClientRect(): { top: number; bottom: number } };
}

/** A wave leaves a place each time, and has faded when the next one leaves. Slow, as a map stays open for hours. */
export const PULSE_MS = 2_500;
const FRAME_MS = 33;
const FADE_MS = 500;
/** Never more waves at a time: beyond, they cover the map, and nothing on it is the important thing any more. */
export const MOST_WAVES = 40;
/** Places closer than this send one wave together. */
const APART_PX = 12;
/** On a map narrower than this the whole globe is small, and full waves would cover one another. */
const NARROW_PX = 480;
const DOT_PX = 5;
/** Outside whatever stands at the place, the one ring of a reader who asked for less motion. */
export const STILL_PX = 6;
const RAD = Math.PI / 180;
const WORLD_PX = 512;

/** How far a wave runs, in pixels. Many places lie close together. */
export const pulseReach = (count: number, width: number): number => (count > 12 ? 30 : 40) * (width < NARROW_PX ? 0.5 : 1);

/**
 * One of several places of one colour that would lie on top of one another on the screen. The one with the biggest mark stays.
 * With more than MOST_WAVES left, places farther and farther apart count as together until few enough are.
 */
export function pulseSpots(spots: readonly PulseSpot[], zoom: number): Required<PulseSpot>[] {
  const full = spots.map((s) => ({ color: MAIN_COLOR, from: DOT_PX, ...s })).sort((a, b) => b.from - a.from);
  for (let px = APART_PX; ; px *= 1.3) {
    const kept = apart(full, zoom, px);
    if (kept.length <= MOST_WAVES) return kept;
  }
}

function apart(spots: readonly Required<PulseSpot>[], zoom: number, px: number): Required<PulseSpot>[] {
  const kept: Required<PulseSpot>[] = [];
  for (const spot of spots) {
    const cos = Math.cos(spot.lat * RAD);
    const degrees = (px * 360 * cos) / (WORLD_PX * 2 ** zoom);
    const lies = (k: PulseSpot): boolean => Math.hypot(k.lat - spot.lat, (((k.lon - spot.lon + 540) % 360) - 180) * cos) < degrees;
    if (!kept.some((k) => k.color === spot.color && lies(k))) kept.push(spot);
  }
  return kept;
}

/** Every place starts at a moment of its own, 0..1, so that they never flash together. */
const ownTime = (lon: number, lat: number): number => { const v = Math.sin(lon * 127.1 + lat * 311.7) * 43758.5453; return v - Math.floor(v); };

/** Web Mercator, 0..1, colour, the time of its own beat, and where its waves start: what each place brings to the shader. */
export function pulseValues(spots: readonly Required<PulseSpot>[]): Float32Array<ArrayBuffer> {
  return new Float32Array(spots.flatMap(({ lon, lat, color, from }) => [
    (lon + 180) / 360, (1 - Math.asinh(Math.tan(lat * RAD)) / Math.PI) / 2, ...rgb(color), ownTime(lon, lat), from,
  ]));
}

const VERTEX = `
in vec2 a_pos;
in vec4 a_look;
in float a_from;
uniform float u_reach;
out vec2 v_px;
out vec4 v_look;
out float v_from;
void main() {
  vec4 here = projectTile(a_pos);
  v_from = a_from;
  v_px = vec2(a_corner.x * 2.0 - 1.0, a_corner.y) * (u_reach + a_from + 3.0);
  v_look = a_look;
  gl_Position = here + vec4(v_px * u_scale * 2.0 / u_screen * here.w, 0.0, 0.0);
}`;

const FRAGMENT = `
in vec2 v_px;
in vec4 v_look;
in float v_from;
uniform float u_beats;
uniform float u_reach;
uniform float u_still;
uniform float u_strength;
out vec4 color;
float ring(float r, float at, float wide) { return 1.0 - smoothstep(wide * 0.5, wide * 0.5 + 1.2, abs(r - at)); }
float wave(float r, float turn) {
  float run = 1.0 - (1.0 - turn) * (1.0 - turn);
  return ring(r, mix(v_from, v_from + u_reach - ${DOT_PX}.0, run), mix(3.4, 1.4, turn)) * pow(1.0 - turn, 1.2) * smoothstep(0.0, 0.08, turn);
}
void main() {
  float r = length(v_px);
  float beats = u_beats + v_look.a;
  float out_of_mark = max(0.0, r - v_from + ${DOT_PX}.0);
  float glow = exp(-out_of_mark * out_of_mark / (u_reach * 3.2)) * (0.36 + 0.1 * cos(fract(beats) * 6.28318));
  float moving = max(glow, wave(r, fract(beats)));
  float still = ring(r, v_from + ${STILL_PX}.0, 3.0);
  // A mark bigger than a dot holds something to read.
  float clear = v_from > ${DOT_PX}.5 ? smoothstep(v_from - 1.0, v_from, r) : 1.0;
  float alpha = mix(moving, still, u_still) * u_strength * clear;
  color = vec4(mix(v_look.rgb, vec3(1.0), 0.18) * alpha, alpha);
}`;

/** A device that needs longer than this for a frame, again and again, gets still pictures. */
const SLOW_FRAME_MS = 70;
const SLOW_FRAMES = 60;
function paceWatch(): () => boolean {
  let last = 0;
  let slow = 0;
  return () => {
    const now = performance.now();
    const gap = now - last;
    last = now;
    // A pause, such as a hidden tab, is not slowness.
    if (gap <= 1_000) slow = Math.max(0, slow + (gap > SLOW_FRAME_MS ? 1 : -1));
    return slow > SLOW_FRAMES;
  };
}

export interface Pulse {
  /** Call again after a zoom: which places lie together depends on it. */
  show(spots: readonly PulseSpot[]): void;
  /** Fades out, then takes itself off the map. */
  stop(): void;
}
let made = 0;

/**
 * With `isStill`, for a reader who asked for less motion, a thick ring stands round each place and nothing is drawn anew.
 * `under` is the layer the waves lie under, such as the discs with numbers: a wave of one place must not run over the number
 * of the next. Add that layer first; without it on the map the waves lie on top. `onSlow` is called once when the device is
 * too slow and the waves turn into still rings: say so on the screen, or the map looks broken.
 */
export function startPulse(map: PulseMap, isStill: boolean, { under, onSlow }: { under?: string; onSlow?: () => void } = {}): Pulse {
  const id = `std-pulse-${++made}`;
  const start = performance.now();
  const isSlow = paceWatch();
  let still = isStill;
  let reach = 0;
  let stoppedAt: number | null = null;
  let drawnAt = 0;
  let frame = 0;
  const strength = (now: number): number => {
    if (isStill) return 1;
    const rise = Math.min(1, (now - start) / FADE_MS);
    return stoppedAt === null ? rise : rise * Math.max(0, 1 - (now - stoppedAt) / FADE_MS);
  };
  const layer = instancedLayer({
    id, attributes: [['a_pos', 2], ['a_look', 4], ['a_from', 1]], vertex: VERTEX, fragment: FRAGMENT,
    uniforms: (set) => {
      const now = performance.now();
      set('u_beats', ((now - start) / PULSE_MS) % 3_600);
      set('u_reach', reach);
      set('u_still', still ? 1 : 0);
      set('u_strength', strength(now));
    },
    drawn: () => {
      drawnAt = performance.now();
      if (still || !isSlow()) return;
      still = true;
      onSlow?.();
    },
  });
  const remove = (): void => {
    cancelAnimationFrame(frame);
    // The map may be gone already when the page closes.
    if (map.getStyle() && map.getLayer(id)) map.removeLayer(id);
  };
  const isInView = (): boolean => {
    const { top, bottom } = map.getContainer().getBoundingClientRect();
    return bottom > 0 && top < window.innerHeight;
  };
  // A hidden tab gets no frames. Whoever drew the map last counts: an app's own moving layers ask for pictures too.
  const step = (now: number): void => {
    if (stoppedAt !== null && now - stoppedAt > FADE_MS) return remove();
    frame = requestAnimationFrame(step);
    if (now - drawnAt >= FRAME_MS && (!still || strength(now) < 1) && isInView()) map.triggerRepaint();
  };
  map.addLayer(layer, under !== undefined && map.getLayer(under) ? under : undefined);
  if (!isStill) frame = requestAnimationFrame(step);
  return {
    show(spots) {
      const shown = pulseSpots(spots, map.getZoom());
      reach = pulseReach(shown.length, map.getContainer().clientWidth);
      layer.load(pulseValues(shown));
    },
    stop() {
      if (isStill || document.hidden) return remove();
      stoppedAt = performance.now();
    },
  };
}