import { ALERT, KINDS, MAIN_COLOR, MARK_EDGE, PICKED_RING, type LegendRow } from './look';

/**
 * What a place is to the reader's company, as a ring round its mark: the mark inside keeps the shape and the colour of what the
 * place is. Green rings are the company's own places. The corner of a ring holds one badge. All values are in the tables here,
 * and the map, the legend and the specimen draw the same strokes. The words for all of it are the app's.
 */
export const RINGS = {
  /** Known to run today. Only these send waves. */
  own: { color: MAIN_COLOR, radius: 11, width: 3.4, opacity: 1, line: 'whole', far: 6 },
  /** The company's own by the record; nothing says that it still runs. */
  record: { color: MAIN_COLOR, radius: 11, width: 1.8, opacity: 1, line: 'whole', far: 6 },
  /** A call that is open today, and nothing else. */
  tender: { color: '#ffcb2e', radius: 13, width: 1.8, opacity: 1, line: 'whole', far: 6 },
  /** A call that has closed, with no result yet. */
  pending: { color: '#ffcb2e', radius: 13, width: 2.2, opacity: 0.9, line: 'dots', far: 5 },
  coming: { color: '#fff4e6', radius: 13, width: 1.8, opacity: 1, line: 'pieces', far: 6 },
  rival: { color: KINDS.rival.color, radius: 9, width: 2.2, opacity: 1, line: 'whole', far: 3 },
} as const;
export type Ring = keyof typeof RINGS;
export const RING_IDS = Object.keys(RINGS) as Ring[];
/** How far an order is. */
export const ORDER_RING_IDS = ['tender', 'pending', 'coming'] as const satisfies readonly Ring[];
export type OrderRing = (typeof ORDER_RING_IDS)[number];
export const isOrderRing = (ring: Ring): ring is OrderRing => (ORDER_RING_IDS as readonly Ring[]).includes(ring);

/** From this zoom on the rings are drawn in full; farther out as small ones. */
export const RING_ZOOM = 4.5;
/** Round a green ring there is room for one more, and this is its radius. */
export const OUTER_RADIUS = 16.5;
/** The dark rim on each side, which keeps a ring readable on a photo. */
export const RIM = 1.3;
/** The dark ground inside the ring of an order, under the mark: white ships beneath would hide a white ring. */
export const RING_GROUND = { color: MARK_EDGE, opacity: 0.75, rings: ORDER_RING_IDS } as const;
const LIKELY_WIDTH = 3.4;
const PIECES = { near: 8, outer: 8, far: 6 } as const;
/** Of each piece of a ring in pieces, how much is drawn. */
const DRAWN = 0.6;
const DOTS = { near: 14, outer: 18, far: 8 } as const;
const FAR_WIDTH = { whole: 1.6, pieces: 1.6, dots: 1.8 } as const;
const FAR_RIVAL_WIDTH = 1.2;
const STAR = { outer: 5.5, inner: 2.3, rim: 1.2, hollow: 1.3 } as const;
const ALERT_RADIUS = 5;
const RIVAL_DOT = { radius: 3.2, rim: 1.2 } as const;
const CORNERS = { side: 38, arm: 8, width: 2, rim: 1 } as const;

/** The box a ring is drawn in, about its middle. */
export const RING_BOX = 44;
const MIDDLE = RING_BOX / 2;
type Spot = readonly [x: number, y: number];
const at = (angle: number, radius: number, [x, y]: Spot = [MIDDLE, MIDDLE]): string => `${(x + radius * Math.sin(angle)).toFixed(2)} ${(y - radius * Math.cos(angle)).toFixed(2)}`;
const arc = (radius: number, from: number, to: number, middle?: Spot): string => `M${at(from, radius, middle)}A${radius} ${radius} 0 0 1 ${at(to, radius, middle)}`;
const circle = (radius: number, middle?: Spot): string => `${arc(radius, 0, Math.PI, middle)}${arc(radius, Math.PI, 2 * Math.PI, middle)}`;
/** For what is filled: one path, or each half would be closed by itself. */
const disc = (radius: number, [x, y]: Spot): string => `M${x - radius} ${y}a${radius} ${radius} 0 1 1 ${2 * radius} 0a${radius} ${radius} 0 1 1 ${-2 * radius} 0Z`;
const around = (count: number, draw: (angle: number) => string): string => Array.from({ length: count }, (_, i) => draw((2 * Math.PI * i) / count)).join('');
type Size = 'near' | 'outer' | 'far';
const LINES: Record<(typeof RINGS)[Ring]['line'], (radius: number, size: Size) => string> = {
  whole: (radius) => circle(radius),
  pieces: (radius, size) => {
    const half = (DRAWN * Math.PI) / PIECES[size];
    return around(PIECES[size], (angle) => arc(radius, angle - half, angle + half));
  },
  // A short line with round ends is a dot. A canvas draws nothing for one of no length, so it must outlast the rounding of its numbers.
  dots: (radius, size) => around(DOTS[size], (angle) => `M${at(angle, radius)}L${at(angle + 0.1 / radius, radius)}`),
};
/** How far from the middle, to the side and up, a badge stands on a ring of this radius. */
const badgeAt = (radius: number): number => (radius >= OUTER_RADIUS ? 13 : radius >= 13 ? 10 : radius >= 9 ? 9 : 7);
const star = (middle: Spot): string => `M${Array.from({ length: 10 }, (_, i) => at((i * Math.PI) / 5, i % 2 === 0 ? STAR.outer : STAR.inner, middle)).join('L')}Z`;

export interface RingLook {
  /** An order with good reasons: a filled star at the upper right, and a thicker ring. */
  isLikely?: boolean;
  /** An order worth trying for: a hollow star. Not drawn from afar. */
  isReach?: boolean;
  /** Something is wrong there: the mark of an alert takes the corner of the star. */
  hasAlert?: boolean;
  /** The place has a green ring inside this one. */
  isOuter?: boolean;
  /** Small, for a map that shows a continent or more. */
  isFar?: boolean;
}
/** `width` 0 on a filled stroke: no line round it. */
export interface RingStroke { path: string; color: string; width: number; isFilled: boolean; isRound: boolean; opacity: number }

const isThick = (ring: Ring, { isLikely = false }: RingLook): boolean => isLikely && isOrderRing(ring);
export const ringRadius = (ring: Ring, { isOuter = false, isFar = false }: RingLook = {}): number => (isFar ? RINGS[ring].far : isOuter ? OUTER_RADIUS : RINGS[ring].radius);
/** The outermost pixel of a ring with its rim, where the waves of a place may start. */
export const ringEdge = (ring: Ring, look: RingLook = {}): number => ringRadius(ring, look) + widthOf(ring, look) / 2 + RIM;

function widthOf(ring: Ring, look: RingLook): number {
  const { line } = RINGS[ring];
  if (look.isFar) return ring === 'rival' ? FAR_RIVAL_WIDTH : FAR_WIDTH[line];
  // A thicker line would make the dots run together.
  return isThick(ring, look) && line !== 'dots' ? LIKELY_WIDTH : RINGS[ring].width;
}

const stroke = (path: string, color: string, width: number, more: Partial<RingStroke> = {}): RingStroke => ({ path, color, width, isFilled: false, isRound: false, opacity: 1, ...more });
type Badge = 'alert' | 'likely' | 'reach';
/** The corner has room for one: the alert first. */
function badgeOf(ring: Ring, { isLikely, isReach, hasAlert, isFar }: RingLook): Badge | null {
  if (hasAlert) return 'alert';
  if (!isOrderRing(ring)) return null;
  return isLikely ? 'likely' : isReach && !isFar ? 'reach' : null;
}
function badgeStrokes(badge: Badge, color: string, offset: number, opacity: number): RingStroke[] {
  const middle: Spot = [MIDDLE + offset, MIDDLE - offset];
  if (badge === 'alert') {
    const [x, y] = middle;
    return [
      stroke(disc(ALERT_RADIUS, middle), MARK_EDGE, 2 * STAR.rim), stroke(disc(ALERT_RADIUS, middle), ALERT.color, 0, { isFilled: true }),
      stroke(`M${x} ${y - 2.9}V${y + 0.5}M${x} ${y + 2.6}V${y + 2.7}`, ALERT.ink, 1.5, { isRound: true }),
    ];
  }
  const path = star(middle);
  if (badge === 'likely') return [stroke(path, MARK_EDGE, 2 * STAR.rim, { opacity }), stroke(path, color, 0, { isFilled: true, opacity })];
  return [stroke(path, MARK_EDGE, 2 * STAR.rim + STAR.hollow, { opacity }), stroke(path, MARK_EDGE, 0, { isFilled: true }), stroke(path, color, STAR.hollow, { opacity })];
}

/** What to draw, from the lowest. */
export function ringStrokes(ring: Ring, look: RingLook = {}): RingStroke[] {
  const { color, line, opacity } = RINGS[ring];
  const radius = ringRadius(ring, look);
  const width = widthOf(ring, look);
  const path = LINES[line](radius, look.isFar ? 'far' : look.isOuter ? 'outer' : 'near');
  const isRound = line === 'dots';
  const badge = badgeOf(ring, look);
  return [
    // Dots lie on one dark band: with a rim round each they look like beads on a photo.
    stroke(isRound ? circle(radius) : path, MARK_EDGE, width + 2 * RIM, { opacity }), stroke(path, color, width, { isRound, opacity }),
    ...(badge ? badgeStrokes(badge, color, badgeAt(radius), opacity) : []),
  ];
}

/** Each arm of the dark edge reaches as far past the end of the white one as it stands out at its sides. */
const corners = (longer: number): string => ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([x, y]) => {
  const [cx, cy] = [MIDDLE + (x * CORNERS.side) / 2, MIDDLE + (y * CORNERS.side) / 2];
  const arm = CORNERS.arm + longer;
  return `M${cx - x * arm} ${cy}L${cx} ${cy}L${cx} ${cy - y * arm}`;
}).join('');
const BESIDE: Spot = [MIDDLE - badgeAt(RINGS.tender.radius), MIDDLE - badgeAt(RINGS.tender.radius)];
/** What stands beside a ring: the dot of a rival where the ring speaks of an order, and the corners round what the reader has picked. */
export const SIDE_MARKS = {
  'rival-seen': [stroke(disc(RIVAL_DOT.radius + RIVAL_DOT.rim, BESIDE), MARK_EDGE, 0, { isFilled: true }), stroke(disc(RIVAL_DOT.radius, BESIDE), RINGS.rival.color, 0, { isFilled: true })],
  picked: [stroke(corners(CORNERS.rim), MARK_EDGE, CORNERS.width + 2 * CORNERS.rim), stroke(corners(0), PICKED_RING.color, CORNERS.width)],
} as const satisfies Record<string, readonly RingStroke[]>;
export type SideMark = keyof typeof SIDE_MARKS;
export const SIDE_MARK_IDS = Object.keys(SIDE_MARKS) as SideMark[];

/** The inside of an `<svg viewBox="0 0 44 44">`. */
export const strokesSvg = (strokes: readonly RingStroke[]): string => strokes.map(({ path, color, width, isFilled, isRound, opacity }) =>
  `<path d="${path}" fill="${isFilled ? color : 'none'}"${width > 0 ? ` stroke="${color}" stroke-width="${width}" stroke-linejoin="round"${isRound ? ' stroke-linecap="round"' : ''}` : ''}${opacity < 1 ? ` opacity="${opacity}"` : ''}/>`).join('');
export const ringSvg = (ring: Ring, look?: RingLook): string => strokesSvg(ringStrokes(ring, look));
export const sideMarkSvg = (mark: SideMark): string => strokesSvg(SIDE_MARKS[mark]);

/** The name of the picture on the map. Two looks that are drawn alike have one name. */
export function ringImageId(ring: Ring, look: RingLook = {}): string {
  const badge = badgeOf(ring, look);
  // The alert hides the star, but the ring stays thick where it can be.
  const isLikelySeen = badge === 'likely' || (isThick(ring, look) && widthOf(ring, look) !== widthOf(ring, { ...look, isLikely: false }));
  return `std-ring-${ring}${isLikelySeen ? '-likely' : ''}${badge && badge !== 'likely' ? `-${badge}` : ''}${look.isFar ? '-far' : look.isOuter ? '-outer' : ''}`;
}
export const sideMarkId = (mark: SideMark): string => `std-side-${mark}`;

/** Where several lie at one spot, which one is on top; and which one a place shows when it is several things. */
export const ringOrder = (ring: Ring, isLikely = false): number => ({ rival: 0, pending: 1, coming: 3, tender: 5, record: 7, own: 7 })[ring] + (isLikely && isOrderRing(ring) ? 1 : 0);

/** The row of a legend is 20 wide: the middle of the box, where the ring and its badge are. */
const LEGEND_PART = 32;
/** The rows of a legend, always in the order of the table, in the words of the app. A ring without a word is left out. */
export const ringRows = (words: Partial<Record<Ring, string>>, look: RingLook = {}): LegendRow[] => RING_IDS.flatMap((id) => {
  const label = words[id];
  if (label === undefined) return [];
  const scale = 20 / LEGEND_PART;
  return [{ id, label, svg: `<g transform="scale(${scale}) translate(${(LEGEND_PART - RING_BOX) / 2} ${(LEGEND_PART - RING_BOX) / 2})">${ringSvg(id, look)}</g>` }];
});
