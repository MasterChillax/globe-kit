import type { Registry, Waiver } from './types';

/** `ending`: the last days are running. `ended`: the source may no longer be used. */
export type WaiverState = 'open' | 'ending' | 'ended';
export const WAIVER_NOTICE_DAYS = 30;

const DAY_MS = 86_400_000;
function dayOf(date: string, what: string): number {
  const at = Date.parse(date);
  // A date in another form would compare as text and might never end.
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(at) || new Date(at).toISOString().slice(0, 10) !== date) throw new Error(`globe-kit: ${what} is not a date (YYYY-MM-DD): ${date}`);
  return at / DAY_MS;
}
const daysLeft = (waiver: Waiver, today: string): number => dayOf(waiver.expires, `the end of the waiver for ${waiver.host} (${waiver.app})`) - dayOf(today, 'today');

/** The last day itself is still allowed. */
export function waiverState(waiver: Waiver, today: string): WaiverState {
  const left = daysLeft(waiver, today);
  if (left < 0) return 'ended';
  return left <= WAIVER_NOTICE_DAYS ? 'ending' : 'open';
}

/**
 * One line per waiver of an app that needs someone: an app's CI fails on `ended` and warns on `ending`.
 *
 * Every app switches this on with its next version of the kit, except kinx: both of its waivers ended on 2026-11-15, so
 * the check would stop all of its deploys. It waits there for the owner's answer (kinx-monitor-dashboard#66).
 * A new end date is the owner's decision; do not move one to make this pass.
 */
export function waiverNotices(registry: Pick<Registry, 'waivers'>, app: string, today: string): { ended: string[]; ending: string[] } {
  const lines = (state: WaiverState, when: (waiver: Waiver) => string): string[] =>
    registry.waivers.filter((w) => w.app === app && waiverState(w, today) === state).map((w) => `${w.app}: ${w.host} ${when(w)} (${w.issue}) - ${w.reason}`);
  return {
    ended: lines('ended', (w) => `허용이 ${w.expires}에 끝남`),
    ending: lines('ending', (w) => `허용이 ${w.expires}에 끝날 예정, ${daysLeft(w, today)}일 남음`),
  };
}