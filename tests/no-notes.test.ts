import { describe, expect, it } from 'vitest';
import registry from '../registry/providers.json';

/** The list goes to every browser whole, and this repository is public. What we think of a provider belongs in neither. */
const NOTE = /^(_.*|notes?|memo|remarks?|comments?|why|todo)$/i;
function notesIn(value: unknown, at = 'registry'): string[] {
  if (value === null || typeof value !== 'object') return [];
  return Object.entries(value).flatMap(([key, one]) => [...(!Array.isArray(value) && NOTE.test(key) ? [`${at}.${key}`] : []), ...notesIn(one, `${at}.${key}`)]);
}

describe('the list of providers', () => {
  it('holds no note at any depth', () => expect(notesIn(registry)).toEqual([]));
  it('would find one', () => expect(notesIn({ a: [{ license: { note: 'x' } }], _b: 1 })).toEqual(['registry.a.0.license.note', 'registry._b']));
  it('names no app of ours', () => expect(JSON.stringify(registry)).not.toMatch(/monitor|kinx|jarvis|totalsoft|\bdts\b|corea/i));
});
