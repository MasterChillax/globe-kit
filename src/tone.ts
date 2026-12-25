/** `full` is the photo as served; `muted` dims it, for an app whose names have no dark edge of their own. */
export type PhotoTone = 'muted' | 'full';
/** Of every photo, unless an app says otherwise: chosen by eye from three levels over a port and a desert (2026-12-25). */
export const DEFAULT_TONE: PhotoTone = 'full';

/** `muted` measured on toned photos (2026-12-24): white names keep a contrast of 4.6 over nine tenths of a bright desert, the
 * worst ground, and ships and containers can still be told apart. Teal and red marks stay under 1.5 there: they need a dark rim. */
export const PHOTO_TONES = {
  full: { saturation: 0, brightnessMax: 1 },
  muted: { saturation: -0.3, brightnessMax: 0.62 },
} as const;
