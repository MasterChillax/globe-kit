/**
 * NASA fills a daily picture with black where the sun stood too low to see by: in December from about 56 degrees north on,
 * long before the polar night. Black is no picture, so it is taken out and the map under it shows. Only there and only
 * from the side of the pole on, or the dark sea would get holes.
 */
const DEG = Math.PI / 180;
const TILT = 23.44;

/** The latitude over which the sun stands at noon. Within half a degree, which is enough here. */
export function sunLatitude(date: string): number {
  const start = Date.parse(`${date.slice(0, 4)}-01-01`);
  const day = (Date.parse(date) - start) / 86_400_000 + 1;
  return -TILT * Math.cos(((360 / 365) * (day + 10)) * DEG);
}

/** Degrees between the place and the sun at noon where the black begins. Measured on 2026-12-23 (north, 77.6 to 80) and
 * 2026-06-21 (south, 71.5 to 77): the satellite passes the south at another hour. */
const LOW_SUN = { looked: 68, north: 79, south: 76 } as const;
const latitudeAt = (y: number, z: number): number => Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / 2 ** z))) / DEG;

/** From which sides the black comes into this tile: none when the sun stood high enough over all of it, both near the equinox where one tile holds both poles. */
export function darkSides(date: string, z: number, y: number): ('north' | 'south')[] {
  const sun = sunLatitude(date);
  return [...(latitudeAt(y, z) - sun > LOW_SUN.looked ? ['north' as const] : []), ...(sun - latitudeAt(y + 1, z) > LOW_SUN.looked ? ['south' as const] : [])];
}

/** The sum of the three colours. JPEG leaves a shimmer in the black beside the picture; without room for it, spikes stay. */
const BLACK_SUM = 36;
/** The first rows of the picture are a mix with the black, and the next ones come in softly. */
const FRINGE = 2;
const SOFT = 4;

/** Makes the black run of every column transparent, from the dark side to the first row of the picture. Changes `rgba`. */
export function clearDark(rgba: Uint8ClampedArray, width: number, side: 'north' | 'south'): void {
  const height = rgba.length / 4 / width;
  const at = (row: number, column: number): number => ((side === 'north' ? row : height - 1 - row) * width + column) * 4;
  for (let column = 0; column < width; column += 1) {
    let run = 0;
    while (run < height) {
      const i = at(run, column);
      if (rgba[i]! + rgba[i + 1]! + rgba[i + 2]! > BLACK_SUM) break;
      run += 1;
    }
    if (run === 0) continue;
    const from = run + FRINGE;
    for (let row = 0; row < Math.min(height, from + SOFT); row += 1) rgba[at(row, column) + 3] = row < from ? 0 : Math.round((255 * (row - from + 1)) / (SOFT + 1));
  }
}

/** Where the picture ends on that day, or null when it reaches as far as the map does. */
export function darkFrom(date: string): { side: 'north' | 'south'; latitude: number } | null {
  const sun = sunLatitude(date);
  const side = sun < 0 ? 'north' : 'south';
  const latitude = Math.round(LOW_SUN[side] - Math.abs(sun));
  return latitude >= 75 ? null : { side, latitude };
}

/** The scheme of the tiles that pass through here. */
export const DAYLIGHT_SCHEME = 'std-daylight';
export const daylightUrl = (url: string): string => url.replace(/^https:/, `${DAYLIGHT_SCHEME}:`);
const TILE = /\/(\d{4}-\d{2}-\d{2})\/[^/]+\/(\d+)\/(\d+)\/\d+\.\w+$/;

export interface DaylightTile { data: ImageBitmap | ArrayBuffer }
export type DaylightLoader = (request: { url: string }, abort: AbortController) => Promise<DaylightTile>;
/** What MapLibre's addProtocol() takes: `maplibregl.addProtocol(DAYLIGHT_SCHEME, loadDaylight)`, once for the page. */
export const loadDaylight: DaylightLoader = async ({ url }, abort) => {
  const real = url.replace(`${DAYLIGHT_SCHEME}:`, 'https:');
  const answer = await fetch(real, { signal: abort.signal });
  if (!answer.ok) throw new Error(`NASA GIBS HTTP ${answer.status}`);
  const [, date, z, y] = TILE.exec(real) ?? [];
  const sides = date ? darkSides(date, Number(z), Number(y)) : [];
  if (sides.length === 0) return { data: await answer.arrayBuffer() };
  const bitmap = await createImageBitmap(await answer.blob());
  const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
  const context = canvas.getContext('2d', { willReadFrequently: true })!;
  context.drawImage(bitmap, 0, 0);
  bitmap.close();
  const picture = context.getImageData(0, 0, canvas.width, canvas.height);
  for (const side of sides) clearDark(picture.data, canvas.width, side);
  return { data: await createImageBitmap(picture) };
};
