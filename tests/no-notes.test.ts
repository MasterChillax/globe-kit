import { describe, expect, it } from 'vitest';
import registry from '../registry/providers.json';

/** The list goes to every browser whole, and this repository is public. What we think of a provider belongs in neither. */
/** Every field the list may have. A new one is added here on purpose, after asking whether the whole world may read it. */
const FIELDS = new Set([
  'attribution', 'attributionInStyle', 'blackInLowSun', 'bounds', 'cacheable', 'consentId', 'consentRequiredFor', 'datesUrl', 'denied', 'encoding',
  'expect', 'exposure', 'fallback', 'host', 'id', 'keyPlacement', 'keyRequired', 'kind', 'korea', 'label', 'labelFixtures', 'lat', 'layerId',
  'layerMaxzoom', 'layerMinzoom', 'license', 'lng', 'lookbackDays', 'maxzoom', 'minzoom', 'name', 'noElevationReadoutOnNative', 'opacity',
  'platforms', 'providers', 'publicDemMaxResolutionMetres', 'reason', 'recent', 'record', 'role', 'settleDays', 'sourceLayer', 'styleUrl', 'tileSize',
  'tiles', 'updated', 'url', 'usage', 'verified', 'version', 'visibility', 'waivers', 'zoom',
]);
function strangeIn(value: unknown, at = 'registry'): string[] {
  if (value === null || typeof value !== 'object') return [];
  return Object.entries(value).flatMap(([key, one]) => [...(!Array.isArray(value) && !FIELDS.has(key) ? [`${at}.${key}`] : []), ...strangeIn(one, `${at}.${key}`)]);
}

describe('the list of providers', () => {
  it('holds no field but the known ones, at any depth', () => expect(strangeIn(registry)).toEqual([]));
  it.each(['note', 'licenseNote', 'devComment', 'memos', '_why'])('would find a field named %s', (name) => expect(strangeIn({ providers: [{ license: { [name]: 'x' } }] })).toEqual([`registry.providers.0.license.${name}`]));
  // The names themselves are looked for before a push (scripts/check-names.mjs): written here they would be public.
  it('names no app: a waiver belongs in the repository of its app', () => expect(registry.waivers).toEqual([]));
});
