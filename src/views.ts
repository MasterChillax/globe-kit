import type { BasemapView } from './basemap';

/** The choices of ground, the same in every app: these names, in this order. One of them is on. */
export const VIEWS = [
  { id: 'auto', label: '자동', hint: '멀리서는 어두운 지도, 가까이 가면 위성 사진' },
  { id: 'satellite', label: '위성 사진', hint: '어느 거리에서나 위성 사진' },
  { id: 'dark', label: '어두운 지도', hint: '사진 없이 지형 음영과 건물' },
  { id: 'night', label: '야간 영상', hint: '밤의 불빛(NASA Black Marble, 2016). 가까이 가면 어두운 지도' },
] as const satisfies readonly { id: BasemapView; label: string; hint: string }[];
export const FIRST_VIEW: BasemapView = 'auto';

/** Not a ground but a picture over whichever ground is on: a switch of its own, off at first. */
export const RECENT_SWITCH = { label: '최근 위성 겹치기', hint: 'NASA가 날마다 올리는 사진. 찍은 날을 지도에 적는다' } as const;