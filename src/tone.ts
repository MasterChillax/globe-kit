/** `muted` keeps an app's own marks and names readable on a photo; `full` is the photo as served. */
export type PhotoTone = 'muted' | 'full';

/** `muted` measured on toned photos (2026-12-24): white names keep a contrast of 4.6 over nine tenths of a bright desert, the
 * worst ground, and ships and containers can still be told apart. Teal and red marks stay under 1.5 there: they need a dark rim. */
export const PHOTO_TONES = {
  full: { saturation: 0, brightnessMax: 1 },
  muted: { saturation: -0.3, brightnessMax: 0.62 },
} as const;
