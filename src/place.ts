import { RINGS, ringEdge, ringImageId, ringOrder, ringRadius, isOrderRing, sideMarkId, type OrderRing, type RingLook } from './relation';
import type { PulseSpot } from './pulse';

/** What an app says of a place. The kit makes the picture of it, so that one thing looks alike on every map. */
export interface PlaceRelation {
  /** The company's own place: `live` where a source says that it runs today, `record` where it is only on record. */
  own?: 'live' | 'record';
  /** An order that may come of it, or the rival who has the place. The one highest in rank gets the ring. */
  others?: readonly (OrderRing | 'rival')[];
  isLikely?: boolean;
  isReach?: boolean;
  hasAlert?: boolean;
}
/** The properties of a feature for relationLayers(). Empty names draw nothing. */
export interface PlaceLook {
  ring: string;
  outer: string;
  far: string;
  /** The dot of a rival, where the ring speaks of an order. */
  side: string;
  /** Which place lies over which. */
  over: number;
  /** Radius of the dark ground inside the ring of an order, or 0. */
  ground: number;
  /** The outermost pixel of all of it, where waves may start. */
  edge: number;
  isLive: boolean;
  /** The colour of the ring nearest to the mark; empty for none. */
  tone: string;
}
const NOTHING: PlaceLook = { ring: '', outer: '', far: '', side: '', over: 0, ground: 0, edge: 0, isLive: false, tone: '' };

/** One ring, or a green one with one more outside it. What finds no room is for the card of the place to tell. */
export function placeLook({ own, others = [], isLikely = false, isReach = false, hasAlert = false }: PlaceRelation): PlaceLook {
  const [other = null] = [...others].sort((a, b) => ringOrder(b) - ringOrder(a));
  const isOrder = other !== null && isOrderRing(other);
  if ((isLikely || isReach) && !isOrder) throw new Error('globe-kit: only an order can be likely or a reach');
  if (isLikely && isReach) throw new Error('globe-kit: an order is likely or a reach, not both');
  const mine = own === undefined ? null : own === 'live' ? 'own' : 'record';
  const inner = mine ?? other;
  if (inner === null) {
    if (hasAlert) throw new Error('globe-kit: an alert at a place without a ring is a mark of its own (alertImage)');
    return NOTHING;
  }
  const look: RingLook = { isLikely, isReach, hasAlert, isOuter: mine !== null };
  return {
    ring: ringImageId(inner, mine === null ? look : other === null ? { hasAlert } : {}),
    outer: mine !== null && other !== null ? ringImageId(other, look) : '',
    // From afar the company's own places are discs with a number (groupLayers).
    far: mine === null ? ringImageId(inner, { ...look, isFar: true }) : '',
    side: mine === null && isOrder && others.includes('rival') ? sideMarkId('rival-seen') : '',
    over: Math.max(mine === null ? 0 : ringOrder(mine), other === null ? 0 : ringOrder(other, isLikely)),
    ground: isOrder ? ringRadius(other, look) : 0,
    edge: other === null ? ringEdge(inner) : ringEdge(other, look),
    isLive: own === 'live',
    tone: RINGS[inner].color,
  };
}

/** Close up, the waves of the live places: each leaves outside the outermost ring of its place. */
export const liveSpots = (places: readonly { lat: number; lon: number; look: Pick<PlaceLook, 'isLive' | 'edge'> }[]): PulseSpot[] =>
  places.filter(({ look }) => look.isLive).map(({ lat, lon, look }) => ({ lat, lon, from: look.edge }));
