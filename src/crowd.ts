/** Places on the screen: which lie on one another, and where they go then. Pure, in the pixels of MapLibre's flat map. */
const WORLD_PX = 512;
const RAD = Math.PI / 180;
export interface Spot { lat: number; lon: number }

/** Degrees to the east, as long as those to the north. */
const eastOf = (place: Spot, from: Spot): number => ((((place.lon - from.lon + 540) % 360) + 360) % 360 - 180) * Math.cos(from.lat * RAD);
const pxPerDegree = (scale: number): number => (WORLD_PX * 2 ** scale) / 360;
/** `scale` is the zoom at which a degree of latitude is as long as where the reader looks: at the equator the zoom of the map. */
export const pixelsApart = (a: Spot, b: Spot, scale: number): number => Math.hypot(eastOf(b, a), b.lat - a.lat) * pxPerDegree(scale);
export const middleOf = (places: readonly Spot[]): Spot => {
  const [first] = places as readonly [Spot, ...Spot[]];
  const mean = (of: (place: Spot) => number): number => places.reduce((sum, place) => sum + of(place), 0) / places.length;
  const cos = Math.cos(first.lat * RAD);
  return { lat: mean(({ lat }) => lat), lon: first.lon + mean((place) => eastOf(place, first)) / cos };
};

/** The disc of a group and a little air around it. */
export const GROUP_PX = 36;
export interface GroupPlace extends Spot { state: 'live' | 'record' }
export interface OrderPlace extends Spot { /** ringOrder() of the order. */ order: number; /** RINGS[ring].color of the order. PlaceLook.tone will not do: at an own place it is the green of the inner ring. */ tone: string; isLikely: boolean }
/** The orders that lie under a disc, told by a small number at its lower right. */
export interface GroupMore<O extends OrderPlace = OrderPlace> { count: number; /** Leave these out of the small rings of afar, or they are told twice. */ orders: readonly O[]; /** Of the one highest in rank, and so is the colour. */ order: number; tone: string; hasLikely: boolean }
export interface PlaceGroup<P extends GroupPlace, O extends OrderPlace = OrderPlace> extends Spot { state: P['state']; members: readonly P[]; more: GroupMore<O> | null }

/**
 * The company's own places from afar, those that would lie on one another as one. Live places and those only on record never
 * share a disc: its number must not count what runs with what may not. Where the two lie on one another they are set side by
 * side, so the place of a group is where its disc stands. The closest two join first. `apart` may let an app
 * keep some of them farther or closer; `orders` are the places with an order, own ones among them.
 */
export function groupPlaces<P extends GroupPlace, O extends OrderPlace = OrderPlace>(places: readonly P[], scale: number, { orders = [], apart = () => GROUP_PX }: { orders?: readonly O[]; apart?: (a: readonly P[], b: readonly P[]) => number } = {}): PlaceGroup<P, O>[] {
  const groups = (['record', 'live'] as const).flatMap((state) => joined(places.filter((p) => p.state === state), scale, apart).map((members) => ({ ...middleOf(members), state, members, more: null as GroupMore<O> | null })));
  for (const order of orders) {
    const [nearest] = groups.map((group) => ({ group, px: pixelsApart(group, order, scale) })).filter(({ px }) => px < GROUP_PX).sort((a, b) => a.px - b.px);
    if (!nearest) continue;
    const { more } = nearest.group;
    const { order: rank, tone } = more && more.order >= order.order ? more : order;
    const counted = [...(more?.orders ?? []), order];
    nearest.group.more = { count: counted.length, orders: counted, order: rank, tone, hasLikely: order.isLikely || (more?.hasLikely ?? false) };
  }
  setClear(groups, scale, apart);
  return groups;
}

/** Enough for a crowd to come to rest; two discs need one round. */
const MOST_ROUNDS = 60;
/** Moves discs of a different state off one another, half the way each, and keeps those of the same state as far apart as joining left them. */
function setClear<P extends GroupPlace, O extends OrderPlace>(groups: readonly PlaceGroup<P, O>[], scale: number, apart: (a: readonly P[], b: readonly P[]) => number): void {
  const px = pxPerDegree(scale);
  for (let round = 0, isMoving = true; isMoving && round < MOST_ROUNDS; round += 1) {
    isMoving = false;
    groups.forEach((a, i) => groups.slice(i + 1).forEach((b) => {
      const needed = a.state === b.state ? apart(a.members, b.members) : GROUP_PX;
      const distance = pixelsApart(a, b, scale);
      if (distance >= needed) return;
      isMoving = true;
      // At the very same place they part to the west and the east.
      const [east, north] = distance === 0 ? [1, 0] : [(eastOf(b, a) * px) / distance, ((b.lat - a.lat) * px) / distance];
      const half = (needed + 0.5 - distance) / 2 / px;
      for (const [group, way] of [[a, -1], [b, 1]] as const) {
        group.lon += (way * east * half) / Math.cos(group.lat * RAD);
        group.lat += way * north * half;
      }
    }));
  }
}

function joined<P extends Spot>(places: readonly P[], scale: number, apart: (a: readonly P[], b: readonly P[]) => number): P[][] {
  const groups = places.map((place) => ({ at: place as Spot, members: [place] }));
  for (;;) {
    let least = 1;
    let pair: [number, number] | null = null;
    for (let i = 0; i < groups.length; i += 1) {
      for (let j = i + 1; j < groups.length; j += 1) {
        const share = pixelsApart(groups[i]!.at, groups[j]!.at, scale) / apart(groups[i]!.members, groups[j]!.members);
        if (share < least) [least, pair] = [share, [i, j]];
      }
    }
    if (!pair) return groups.map(({ members }) => members);
    const members = [...groups[pair[0]]!.members, ...groups[pair[1]]!.members];
    groups[pair[0]] = { at: middleOf(members), members };
    groups.splice(pair[1], 1);
  }
}

/** Closer than this, one ring hides the other. */
export const CLOSE_PX = 24;
/** So far apart both rings, and a badge at the corner of one, are clear of the other. */
export const SPREAD_PX = 34;
/** More than so many would need a circle as large as a country: they wait for a closer look. */
export const MOST_SPREAD = 6;
export interface Ringed extends Spot { id: string | number }
export interface Aside extends Spot { /** The side its name goes to, away from the others. */ side: 'west' | 'east' }

/** Rings that would lie on one another, set side by side: where each now stands, by its id. Places that stand clear are not in it. */
export function spreadRings<P extends Ringed>(places: readonly P[], scale: number): ReadonlyMap<P['id'], Aside> {
  const px = pxPerDegree(scale);
  const byId = (a: P, b: P): number => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  const sorted = [...places].sort((a, b) => a.lat - b.lat || byId(a, b));
  const parent = sorted.map((_, i) => i);
  const rootOf = (i: number): number => { let root = i; while (parent[root] !== root) root = parent[root]!; return root; };
  sorted.forEach((one, i) => {
    for (let j = i + 1; j < sorted.length && (sorted[j]!.lat - one.lat) * px < CLOSE_PX; j += 1) if (pixelsApart(one, sorted[j]!, scale) < CLOSE_PX) parent[rootOf(j)] = rootOf(i);
  });
  const crowds = new Map<number, P[]>();
  sorted.forEach((place, i) => { const root = rootOf(i); crowds.set(root, [...(crowds.get(root) ?? []), place]); });
  const moved = new Map<P['id'], Aside>();
  for (const members of crowds.values()) {
    if (members.length < 2 || members.length > MOST_SPREAD) continue;
    const [first] = members as [P, ...P[]];
    const middle = { x: members.reduce((sum, p) => sum + eastOf(p, first), 0) / members.length, lat: members.reduce((sum, p) => sum + p.lat, 0) / members.length };
    // Two stand level with one another, more on a circle, each on the side where it lies.
    const angleOf = (place: P): number => Math.atan2(place.lat - middle.lat, eastOf(place, first) - middle.x);
    const isPair = members.length === 2;
    const round = [...members].sort((a, b) => (isPair ? eastOf(b, first) - eastOf(a, first) : angleOf(a) - angleOf(b)) || byId(a, b));
    const radius = SPREAD_PX / (2 * Math.sin(Math.PI / members.length)) / px;
    const start = isPair ? 0 : angleOf(round[0]!);
    round.forEach(({ id }, i) => {
      const angle = start + (2 * Math.PI * i) / members.length;
      moved.set(id, {
        lat: middle.lat + radius * Math.sin(angle), lon: first.lon + (middle.x + radius * Math.cos(angle)) / Math.cos(first.lat * RAD), side: Math.cos(angle) < 0 ? 'west' : 'east',
      });
    });
  }
  return moved;
}
