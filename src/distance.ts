import type { LineKind } from './look';
import { KINDS, MARK_EDGE, STAGE_DASH, type Stage } from './look';

/** How wide and how strong pipes and ships are drawn from afar and from near. One table for every map. */
type Expr = unknown[];
interface PipeLook { width: readonly [far: number, mid: number, near: number]; opacity: readonly [far: number, near: number] }
const WIDTH_ZOOMS = [1, 4, 8] as const;
const OPACITY_ZOOMS = [3, 7] as const;
/** Thousands of running pipes lie faintly under everything; the few being built or proposed are what a reader looks for. */
export const PIPE_LOOK: Readonly<Record<'running' | 'ahead', PipeLook>> = {
  running: { width: [0.3, 0.6, 2.5], opacity: [0.22, 0.55] },
  ahead: { width: [0.8, 1.5, 3], opacity: [0.6, 0.95] },
};
/** The dark edge on each side, in pixels. Thinner than LINE_EDGE.photo: from afar there are thousands of pipes of 0.3 px, and
 * their edges would darken the photo. */
export const PIPE_EDGE = 0.8;
/** A pipe drawn as a sketch and not along its route is this much fainter. */
export const SCHEMATIC_SHARE = 0.4;

export interface PipePaint { edge: Record<string, unknown>; line: Record<string, unknown> }
/**
 * MapLibre paint for a pipe layer and for the dark edge under it. The edge is for photos: draw it only there
 * (Basemap.overPhoto). `schematic` names the boolean property of a feature that is only a sketch.
 */
export function pipePaint(kind: Extract<LineKind, 'gasPipe' | 'oilPipe'>, stage: Stage, { schematic, tint }: { schematic?: string; tint?: string } = {}): PipePaint {
  const { width, opacity } = PIPE_LOOK[stage === 'running' ? 'running' : 'ahead'];
  const dash = STAGE_DASH[stage];
  const widths = (more = 0): Expr => ['interpolate', ['linear'], ['zoom'], ...WIDTH_ZOOMS.flatMap((zoom, i) => [zoom, width[i]! + more])];
  const strength = (value: number): number | Expr => (schematic ? ['case', ['==', ['get', schematic], true], +(value * SCHEMATIC_SHARE).toFixed(3), value] : value);
  const strengths: Expr = ['interpolate', ['linear'], ['zoom'], ...OPACITY_ZOOMS.flatMap((zoom, i) => [zoom, strength(opacity[i]!)])];
  return {
    // A running pipe is translucent, so its edge lies beside it and not under it: under it the colour would turn dark.
    edge: { 'line-color': MARK_EDGE, 'line-opacity': strengths, ...(stage === 'running' ? { 'line-gap-width': widths(), 'line-width': PIPE_EDGE } : { 'line-width': widths(2 * PIPE_EDGE) }) },
    line: { 'line-color': tint ?? KINDS[kind].color, 'line-width': widths(), 'line-opacity': strengths, ...(dash && { 'line-dasharray': [...dash] }) },
  };
}

/** With the whole globe in sight thousands of ships lie on each other and would outshine the app's own places. */
export const SHIP_AFAR = { zoom: 2.5, nearZoom: 6, share: 0.4 } as const;
/** `isKept`: a MapLibre condition for ships that keep their strength, such as those the reader picked. */
export function shipOpacity(full = 1, isKept?: Expr): Expr {
  const afar = +(full * SHIP_AFAR.share).toFixed(3);
  return ['interpolate', ['linear'], ['zoom'], SHIP_AFAR.zoom, isKept ? ['case', isKept, full, afar] : afar, SHIP_AFAR.nearZoom, full];
}
/** The same share as a number, for a layer that is not drawn by the map's own paint. */
export function shipShareAt(zoom: number): number {
  const { zoom: from, nearZoom, share } = SHIP_AFAR;
  return Math.min(1, Math.max(share, share + ((1 - share) * (zoom - from)) / (nearZoom - from)));
}
