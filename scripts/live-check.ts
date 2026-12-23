/**
 * Live check (network, no key): the real vector style composes into a valid style in every view, and NASA answers a
 * dated picture for real places. Not in CI: it depends on two outside services. Run `pnpm live-check`.
 */
import { validateStyleMin as specValidate } from '@maplibre/maplibre-gl-style-spec';
import {
  createBasemap, keysFrom, loadRegistry, localizeLabels, newestPicture, recentCaption, resolveStack, validateStyleMin,
  type BasemapStyle, type RecentPorts,
} from '../src/index';

const PLACES = { '부산항 신항': { lng: 128.82, lat: 35.08 }, '로테르담 항만': { lng: 4.05, lat: 51.95 }, '사우디 주베일': { lng: 49.6, lat: 27.0 }, '미국 사빈패스 LNG': { lng: -93.87, lat: 29.74 } };
const registry = loadRegistry();
const stack = resolveStack(registry, { app: 'live-check', usage: 'personal', exposure: 'public', platform: 'web', consents: [], keys: keysFrom({ ARCGIS_API_KEY: '{ARCGIS_API_KEY}', VWORLD_KEY: '{VWORLD_KEY}' }) });
const answer = async (url: string): Promise<Response> => {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  return r;
};
const ports: RecentPorts = { text: async (u) => (await answer(u)).text(), size: async (u) => (await (await answer(u)).arrayBuffer()).byteLength };

let failures = 0;
const base = localizeLabels(await (await answer(stack.styleUrl)).json()) as unknown as BasemapStyle;
const basemap = createBasemap(base, stack);
for (const view of ['dark', 'satellite', 'auto', 'night'] as const) {
  const style = basemap.style({ view });
  const problems = [...specValidate(style as never).map((e) => e.message), ...validateStyleMin(style as never, registry, { platform: 'web' }).map((v) => `${v.rule} ${v.where}`)];
  failures += problems.length;
  console.log(`${view}: ${style.layers.length} layers, ${problems.length} problems ${problems.join(' | ')}`);
}
const today = new Date().toISOString().slice(0, 10);
const [viirs, ...thirtyMetre] = stack.recent;
for (const [name, place] of Object.entries(PLACES)) {
  const started = Date.now();
  const [day, near] = await Promise.all([newestPicture([viirs!], place, today, ports), newestPicture(thirtyMetre, place, today, ports)]);
  if (!day || !near) failures += 1;
  console.log(`${name}: ${day ? recentCaption(day) : '없음'} / ${near ? recentCaption(near) : '없음'} (${Date.now() - started} ms)`);
}
process.exit(failures ? 1 : 0);
