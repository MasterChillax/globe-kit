import { describe, expect, test } from 'vitest';
import { loadRegistry, validateStyleMin, waiverNotices, waiverState, type Waiver } from '../src/index';

const waiver: Waiver = { host: 'tiles.example.test', app: 'app-a', reason: 'licence pending', issue: 'app-a#1', expires: '2026-11-15' };
const registry = { ...loadRegistry(), waivers: [waiver, { ...waiver, app: 'app-b', host: 'other.example.test', issue: 'app-b#2', expires: '2027-06-01' }] };

describe('the end of a waiver', () => {
  test.each([
    ['2026-10-15', 'open'], ['2026-10-16', 'ending'], ['2026-11-15', 'ending'], ['2026-11-16', 'ended'], ['2027-01-01', 'ended'],
  ] as const)('on %s it is %s', (today, state) => {
    expect(waiverState(waiver, today)).toBe(state);
  });

  test('the style lint ends it on the same day', () => {
    const style = { version: 8 as const, sources: { x: { type: 'raster', tiles: ['https://tiles.example.test/{z}/{x}/{y}.png'], tileSize: 256, attribution: 'x' } }, layers: [{ id: 'x', type: 'raster', source: 'x' }] };
    const rules = (today: string) => validateStyleMin(style, registry, { platform: 'web', app: 'app-a', today }).map((v) => v.rule);
    expect(rules('2026-11-15')).not.toContain('expired-waiver');
    expect(rules('2026-11-16')).toContain('expired-waiver');
  });

  test('a notice names the app, the source, the day and the issue, and only this app is told', () => {
    const { ended, ending } = waiverNotices(registry, 'app-a', '2026-12-24');
    expect(ending).toEqual([]);
    expect(ended).toHaveLength(1);
    for (const part of ['app-a', 'tiles.example.test', '2026-11-15', 'app-a#1']) expect(ended[0]).toContain(part);
    expect(waiverNotices(registry, 'app-a', '2026-11-05').ending[0]).toContain('10일 남음');
    expect(waiverNotices(registry, 'app-b', '2026-12-24')).toEqual({ ended: [], ending: [] });
  });

  test.each(['2026-11-31', '2026-1-5', 'soon', '20261115'])('an end written as %s is an error, not a waiver without end', (expires) => {
    expect(() => waiverState({ ...waiver, expires }, '2026-12-24')).toThrow(/YYYY-MM-DD/);
  });

  test('every waiver in the registry has a real end and an issue', () => {
    for (const w of loadRegistry().waivers) {
      expect(() => waiverState(w, '2026-01-01')).not.toThrow();
      expect(w.issue).toMatch(/#\d+$/);
    }
  });
});