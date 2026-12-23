/**
 * Live check (network, no key): the real vector style composes into a valid style in every view, and NASA still
 * adds new days. Not in CI: it depends on two outside services. Run `pnpm live-check`.
 */
import { validateStyleMin as specValidate } from '@maplibre/maplibre-gl-style-spec';
import {
  createBasemap, datesFrom, keysFrom, loadRegistry, localizeLabels, readableNames, recentDatesUrl, resolveStack, validateStyleMin,
  type BasemapStyle,
} from '../src/index';

const registry = loadRegistry();
const stack = resolveStack(registry, { app: 'live-check', usage: 'personal', exposure: 'public', platform: 'web', consents: [], keys: keysFrom({ ARCGIS_API_KEY: '{ARCGIS_API_KEY}', VWORLD_KEY: '{VWORLD_KEY}' }) });
const answer = async (url: string): Promise<Response> => {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  return r;
};

let failures = 0;
const base = readableNames(localizeLabels(await (await answer(stack.styleUrl)).json())) as unknown as BasemapStyle;
const basemap = createBasemap(base, stack);
for (const view of ['dark', 'satellite', 'auto', 'night'] as const) {
  const style = basemap.style({ view });
  const problems = [...specValidate(style as never).map((e) => e.message), ...validateStyleMin(style as never, registry, { platform: 'web' }).map((v) => `${v.rule} ${v.where}`)];
  failures += problems.length;
  console.log(`${view}: ${style.layers.length} layers, ${problems.length} problems ${problems.join(' | ')}`);
}
const today = new Date().toISOString().slice(0, 10);
for (const imagery of stack.recent) {
  const newest = datesFrom(await (await answer(recentDatesUrl(imagery, today))).text())[0];
  const isFresh = newest !== undefined && Date.parse(today) - Date.parse(newest) < 7 * 86_400_000;
  if (!isFresh) failures += 1;
  console.log(`${imagery.id}: newest ${newest ?? 'none'}${isFresh ? '' : ' (stale: choose another satellite)'}`);
}
process.exit(failures ? 1 : 0);
