import { firstSymbolLayerId } from './anchors';
import { wrapLng } from './longitude';
import { browserPorts, newestPicture, recentCaption, recentLayer, RECENT_LAYER, type RecentImagery, type RecentPick, type RecentPorts } from './recent';
import { DEFAULT_TONE, type PhotoTone } from './tone';

/** The part of a MapLibre map the daily pictures need. */
export interface RecentMap {
  getCenter(): { lng: number; lat: number };
  getZoom(): number;
  getStyle(): { layers: { id: string; type: string }[] } | undefined;
  getLayer(id: string): unknown;
  getSource(id: string): unknown;
  addSource(id: string, source: never): unknown;
  addLayer(layer: never, before?: string): unknown;
  removeLayer(id: string): unknown;
  removeSource(id: string): unknown;
  on(type: 'moveend', listener: () => void): unknown;
  off(type: 'moveend', listener: () => void): unknown;
}
export interface RecentState {
  status: 'looking' | 'drawn' | 'none' | 'failed';
  /** For the corner of the map: the day of the picture, or why there is none. */
  caption: string;
  /** Hand it on as `recent` of the BasemapChoice, so that the vector map gives way to the picture. */
  drawn: { layerMinzoom: number; layerMaxzoom: number } | null;
}
export interface RecentOptions {
  onChange: (state: RecentState) => void;
  tone?: PhotoTone;
  /** The page has called `maplibregl.addProtocol(DAYLIGHT_SCHEME, loadDaylight)`. Without it the north is black in winter. */
  hasDaylight?: boolean;
  ports?: RecentPorts;
  today?: () => string;
}

/** From this zoom the satellites that see 30 m draw; farther out one day of the whole Earth does. The registry says where. */
export function nearPicturesFrom(recent: readonly RecentImagery[]): number {
  return Math.min(...recent.filter(({ lookbackDays }) => lookbackDays > 0).map(({ layerMinzoom }) => layerMinzoom));
}

/** Pictures are chosen for places about 30 km apart: a map that is moved a little keeps its picture. */
const STEP_DEG = 0.25;
const stepped = (degrees: number): number => Math.round(degrees / STEP_DEG) * STEP_DEG;

/** Draws the latest picture of what is in view over the ground until it is stopped. `recent` comes from ResolvedStack.recent. */
export function startRecent(map: RecentMap, recent: readonly RecentImagery[], { onChange, tone = DEFAULT_TONE, hasDaylight = false, ports = browserPorts(), today = () => new Date().toISOString().slice(0, 10) }: RecentOptions): { stop(): void } {
  const nearFrom = nearPicturesFrom(recent);
  let asked: string | null = null;
  let turn = 0;
  let isLooking = false;
  let picture: { pick: RecentPick; key: string } | null = null;
  let isStopped = false;

  const clear = (): void => {
    picture = null;
    // A map that is gone has taken its layers with it.
    if (!map.getStyle()) return;
    if (map.getLayer(RECENT_LAYER)) map.removeLayer(RECENT_LAYER);
    if (map.getSource(RECENT_LAYER)) map.removeSource(RECENT_LAYER);
  };
  const say = (status: RecentState['status'], caption: string): void => {
    const drawn = picture && { layerMinzoom: picture.pick.imagery.layerMinzoom, layerMaxzoom: picture.pick.imagery.layerMaxzoom };
    onChange({ status, caption, drawn });
  };
  const show = (pick: RecentPick): void => {
    const style = map.getStyle();
    if (!style) return;
    const key = `${pick.imagery.id} ${pick.date}`;
    if (picture?.key !== key) {
      clear();
      const { source, layer } = recentLayer(pick, tone, hasDaylight);
      map.addSource(RECENT_LAYER, source as never);
      map.addLayer(layer as never, firstSymbolLayerId(style.layers) ?? undefined);
    }
    picture = { pick, key };
    say('drawn', recentCaption(pick, map.getZoom()));
  };
  const look = (): void => {
    const isNear = map.getZoom() >= nearFrom;
    const { lng, lat } = map.getCenter();
    const place = isNear ? { lng: stepped(wrapLng(lng)), lat: stepped(lat) } : { lng: 0, lat: 0 };
    const key = `${isNear} ${place.lng} ${place.lat} ${today()}`;
    if (key === asked) {
      // While it looks, what is drawn is still the picture of another place or distance.
      if (picture && !isLooking) say('drawn', recentCaption(picture.pick, map.getZoom()));
      return;
    }
    asked = key;
    isLooking = true;
    const mine = ++turn;
    say('looking', '최근 위성을 찾는 중');
    const isLate = (): boolean => isStopped || mine !== turn;
    newestPicture(recent.filter(({ lookbackDays }) => lookbackDays > 0 === isNear), place, today(), ports).then((pick) => {
      if (isLate()) return;
      isLooking = false;
      if (pick) return show(pick);
      clear();
      say('none', '이곳의 최근 위성이 없습니다');
    }).catch((e: unknown) => {
      if (isLate()) return;
      isLooking = false;
      clear();
      // Asked again with the next move: a lost connection is no answer about the place.
      asked = null;
      say('failed', `최근 위성을 읽지 못했습니다: ${e instanceof Error ? e.message : String(e)}`);
    });
  };
  map.on('moveend', look);
  look();
  return {
    stop() {
      isStopped = true;
      map.off('moveend', look);
      clear();
    },
  };
}