import { BASEMAP_IDS, droppedNotes, type BasemapView } from './basemap';
import type { ResolvedStack } from './resolve-stack';

/** The choices of ground, the same in every app: these names, in this order. One of them is on. */
export const VIEWS = [
  { id: 'auto', label: '자동', hint: '어느 거리에서나 위성 사진. 사진이 오지 않으면 어두운 지도' },
  { id: 'satellite', label: '위성 사진', hint: '어느 거리에서나 위성 사진. 사진이 오지 않으면 NASA의 먼 사진' },
  { id: 'korea', label: '한국 상세', hint: '한국 안에서 V-World 항공 사진. 일부 산업 시설은 흐리게 가려져 있음' },
  { id: 'dark', label: '어두운 지도', hint: '사진 없이 지형 음영과 건물' },
  { id: 'night', label: '야간 영상', hint: '밤의 불빛(NASA Black Marble, 2016). 가까이 가면 어두운 지도' },
] as const satisfies readonly { id: BasemapView; label: string; hint: string }[];
export const FIRST_VIEW: BasemapView = 'auto';

/** Not a ground but a picture over whichever ground is on: a switch of its own, off at first. */
export const RECENT_SWITCH = { label: '최근 위성 겹치기', hint: 'NASA가 날마다 올리는 사진. 찍은 날을 지도에 적는다' } as const;

export interface ViewBounds { west: number; south: number; east: number; north: number }
/**
 * Why a view cannot be picked now, or null. A view that cannot is shown faint with the reason under it, not taken away.
 * `bounds` is what the map shows; ask again after each move.
 */
export function viewBlocked(stack: ResolvedStack, view: BasemapView, bounds: ViewBounds): string | null {
  const layer = (id: string) => stack.layers.find((l) => l.id === id);
  const reason = (label: string): string => droppedNotes(stack).find((note) => note.startsWith(`${label}:`)) ?? `${label}: 이 앱에 없음`;
  if (view === 'satellite') return layer(BASEMAP_IDS.satellite) ? null : reason('위성 사진');
  if (view === 'night') return layer(BASEMAP_IDS.night) ? null : reason('야간 영상');
  if (view !== 'korea') return null;
  const korea = layer(BASEMAP_IDS.korea);
  if (!korea) return reason('한국 상세 사진');
  const box = stack.sources[korea.source]?.bounds;
  // A map over the Pacific gives Korea as -234, or as 486 after a turn.
  const isSeen = !box || ([-360, 0, 360].some((turn) => bounds.west < box[2] + turn && bounds.east > box[0] + turn) && bounds.south < box[3] && bounds.north > box[1]);
  return isSeen ? null : '한국 안에서만';
}
