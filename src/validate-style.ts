import { waiverState } from './waivers';
import type { Platform, Registry } from './types';
import { deniedReason, hostOf } from './registry';

/** The subset of a MapLibre style this lint reads. Extra keys are ignored. */
export interface StyleLike {
  version?: number;
  sources: Record<string, { type: string; tiles?: string[]; url?: string; data?: unknown; tileSize?: number; maxzoom?: number; attribution?: string }>;
  layers: { id: string; type: string; source?: string }[];
  sky?: Record<string, unknown>;
  projection?: unknown;
  terrain?: unknown;
}

export type Rule =
  | 'mapbox-sky-prop' | 'denied-host' | 'key-literal' | 'missing-attribution' | 'missing-tilesize'
  | 'gibs-maxzoom' | 'native-root-key' | 'native-elevation-readout';
/** What is told and stops nothing. */
export type NoticeRule = 'unregistered-host' | 'expired-waiver';

export interface Violation { rule: Rule; where: string; detail: string }
export interface SourceNotice { rule: NoticeRule; where: string; detail: string }
/** `app` and `today` are read by sourceNotices() only; an app may hand the same options to both. */
export interface ValidateOptions { platform: Platform; app?: string; today?: string }

const MAPBOX_SKY = /^sky-(type|atmosphere-|gradient|opacity)/;
/** A key literal: token=/key= followed by 20+ url-safe chars, or a 32-hex path segment (V-World). {PLACEHOLDER}s never match. */
const KEY_LITERAL = /(?:[?&](?:token|key|access_token|apikey)=)[A-Za-z0-9_.-]{20,}|\/[0-9A-Fa-f]{32}\//;
const GIBS_HOST = 'gibs.earthdata.nasa.gov';
const ELEVATION_LAYER = /contour|elev|ele[_-]|height|표고|등고/i;

function registeredHosts(registry: Registry): Set<string> {
  const hosts = new Set<string>();
  for (const p of registry.providers) for (const u of [...(p.tiles ?? []), ...(p.styleUrl ? [p.styleUrl] : [])]) { const h = hostOf(u); if (h) hosts.add(h); }
  return hosts;
}

/** A provider's style pulls its tiles from sibling hosts (CARTO: tiles.basemaps.cartocdn.com under
 * basemaps.cartocdn.com), so a registered host covers its subdomains — label-boundary only, never a suffix. */
function isRegistered(host: string, known: Set<string>): boolean {
  if (known.has(host)) return true;
  for (const k of known) if (host.endsWith(`.${k}`)) return true;
  return false;
}

type Source = StyleLike['sources'][string];
/** A GeoJSON source names its server in `data`; a file of the app's own has no host. */
const urlsOf = (s: Source): string[] => [...(s.tiles ?? []), ...(s.url ? [s.url] : []), ...(typeof s.data === 'string' ? [s.data] : [])];

/**
 * Sources whose terms nobody has written down for this app, or whose waiver has ended. An app prints these and goes on:
 * terms are followed up by a person, and a map does not lose a source it already has because a date passed.
 */
export function sourceNotices(style: Pick<StyleLike, 'sources'>, registry: Registry, opts: { app: string; today: string }): SourceNotice[] {
  const known = registeredHosts(registry);
  return Object.entries(style.sources).flatMap(([id, s]) => urlsOf(s).flatMap((url): SourceNotice[] => {
    const host = hostOf(url);
    if (!host || deniedReason(registry, url) || isRegistered(host, known)) return [];
    const where = `sources.${id}`;
    const waiver = registry.waivers.find((w) => (host === w.host || host.endsWith(`.${w.host}`)) && w.app === opts.app);
    if (!waiver) return [{ rule: 'unregistered-host', where, detail: `${host} is not in the provider registry and has no waiver for app ${opts.app}` }];
    return waiverState(waiver, opts.today) === 'ended'
      ? [{ rule: 'expired-waiver', where, detail: `${host} waiver for ${waiver.app} expired ${waiver.expires} (${waiver.issue})` }] : [];
  }));
}

/** Static lint of a style object: fails fast on what MapLibre would only report as a runtime ErrorEvent
 * (Mapbox-only sky props), on licence violations (denied hosts, leaked keys, missing attribution) and on
 * Korea/native policy (no globe/terrain root keys, no elevation readout layers). Pure, no I/O. */
export function validateStyleMin(style: StyleLike, registry: Registry, opts: ValidateOptions): Violation[] {
  const v: Violation[] = [];

  // Display rules (attribution, tileSize) only matter for sources a layer draws; a source nothing references never
  // requests a tile (the real OpenFreeMap dark style ships one such raster). Licence rules still cover every source.
  const drawn = new Set(style.layers.map((l) => l.source));

  for (const k of Object.keys(style.sky ?? {})) if (MAPBOX_SKY.test(k)) v.push({ rule: 'mapbox-sky-prop', where: 'sky', detail: `${k} is Mapbox-only; MapLibre 5.x globe sky is atmosphere-blend` });

  for (const [id, s] of Object.entries(style.sources)) {
    for (const u of urlsOf(s)) {
      const reason = deniedReason(registry, u);
      if (reason) v.push({ rule: 'denied-host', where: `sources.${id}`, detail: `${hostOf(u)} — ${reason}` });
      if (KEY_LITERAL.test(u)) v.push({ rule: 'key-literal', where: `sources.${id}`, detail: 'a credential literal is embedded in the URL; use a {KEY} placeholder resolved at runtime' });
      const host = hostOf(u);
      const gibsLevel = Number(/GoogleMapsCompatible_Level(\d+)/.exec(u)?.[1] ?? 8);
      if (host === GIBS_HOST && (s.maxzoom ?? 0) > gibsLevel) v.push({ rule: 'gibs-maxzoom', where: `sources.${id}`, detail: `this GIBS layer ends at z${gibsLevel}; maxzoom ${s.maxzoom} overzooms and reads as data` });
    }
    if ((s.type === 'raster' || s.type === 'raster-dem') && drawn.has(id)) {
      if (!s.attribution) v.push({ rule: 'missing-attribution', where: `sources.${id}`, detail: 'raster sources must carry their provider attribution' });
      if (!s.tileSize) v.push({ rule: 'missing-tilesize', where: `sources.${id}`, detail: '256px tiles served without tileSize render one zoom blurry' });
    }
  }

  if (opts.platform === 'native') {
    for (const key of ['projection', 'sky', 'terrain'] as const) if (style[key] !== undefined) v.push({ rule: 'native-root-key', where: key, detail: `${key} is not emitted for MapLibre Native (no globe on phones)` });
    if (registry.korea.noElevationReadoutOnNative) for (const l of style.layers) if (ELEVATION_LAYER.test(l.id)) v.push({ rule: 'native-elevation-readout', where: `layers.${l.id}`, detail: '별표1: 좌표와 등고선·표고값을 휴대폰에 함께 표시할 수 없다' });
  }
  return v;
}
