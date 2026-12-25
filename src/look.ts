/**
 * One look for every map: the same thing has the same colour and the same shape wherever it is drawn. Colour says what a
 * thing is, filling and dashes how far it is. Green belongs to the app's own places alone, so nothing else here is green.
 * The colours were computed, not picked: tests/look.test.ts holds the limits, for normal sight and three colour blindnesses.
 */

/** The app's own places. One value, so the main colour of every map can be changed here. */
export const MAIN_COLOR = '#2ee6a6';
/** The dark rim round every mark, which keeps it readable on a photo. */
export const MARK_EDGE = '#0b1220';

const CIRCLE = 'M10 4a6 6 0 1 0 0 12a6 6 0 1 0 0-12Z';
const RHOMB = 'M10 2.8L17.2 10L10 17.2L2.8 10Z';
export const KINDS = {
  own: { label: '주인공', color: MAIN_COLOR, path: CIRCLE, on: 'point' },
  rival: { label: '경쟁사', color: '#d67dd1', path: CIRCLE, on: 'point' },
  power: { label: '발전소', color: '#dcb4ff', path: CIRCLE, on: 'point' },
  gas: { label: 'LNG·가스·유전', color: '#41aaf9', path: RHOMB, on: 'point' },
  process: { label: '정유·화학·탄소 포집', color: '#d9b10b', path: 'M10 3L17.2 16H2.8Z', on: 'point' },
  industry: { label: '제철·시멘트', color: '#da556b', path: 'M4.7 4.7H15.3V15.3H4.7Z', on: 'point' },
  data: { label: '데이터센터', color: '#7b7bec', path: 'M7.5 3.2h5v4.3h4.3v5h-4.3v4.3h-5v-4.3H3.2v-5h4.3Z', on: 'point' },
  substation: { label: '변전소', color: '#f7f57f', path: 'M6.4 6.4H13.6V13.6H6.4Z', on: 'point' },
  port: { label: '항만·터미널', color: '#a0ebff', path: 'M7.5 4H12.5A3.5 3.5 0 0 1 16 7.5V12.5A3.5 3.5 0 0 1 12.5 16H7.5A3.5 3.5 0 0 1 4 12.5V7.5A3.5 3.5 0 0 1 7.5 4Z', on: 'point' },
  landing: { label: '케이블 착륙점', color: '#ff816b', path: 'M10 7a3 3 0 1 0 0 6a3 3 0 1 0 0-6Z', on: 'point' },
  exchange: { label: '통신 교환점', color: '#ff816b', path: 'M10 3.4L15.8 6.7V13.3L10 16.6L4.2 13.3V6.7Z', on: 'point' },
  ship: { label: '선박', color: '#ffffff', path: 'M10 2.6L15 16.6L10 13.6L5 16.6Z', on: 'point' },
  unknown: { label: '모름·중단', color: '#878391', path: CIRCLE, on: 'point' },
  gasPipe: { label: '가스관', color: '#41aaf9', path: '', on: 'line' },
  oilPipe: { label: '송유관', color: '#b96d14', path: '', on: 'line' },
  powerLine: { label: '송전선', color: '#f7f57f', path: '', on: 'line' },
  cable: { label: '해저 케이블', color: '#ff816b', path: '', on: 'line' },
} as const satisfies Record<string, { label: string; color: string; path: string; on: 'point' | 'line' }>;
export type Kind = keyof typeof KINDS;
/** The order of every legend and every menu. */
export const KIND_IDS = Object.keys(KINDS) as Kind[];

export const STAGES = { running: '운영', building: '건설', planned: '제안', resting: '중단·보류·취소·모름' } as const;
export type Stage = keyof typeof STAGES;
export const STAGE_IDS = Object.keys(STAGES) as Stage[];
/** Line dashes in widths of the line, as MapLibre counts them. Null is a whole line. */
export const STAGE_DASH: Readonly<Record<Stage, readonly number[] | null>> = { running: null, building: [4, 2], planned: [1, 1.6], resting: [1, 4] };

/** The box the shapes are drawn in, and the dot in the middle of one under construction. */
export const MARK_BOX = 20;
export const MARK_CORE = 2.4;
export interface MarkPaint { fill: string; stroke: string; width: number; hasCore: boolean }
/** With a `tint` the colour says something of the app's own, such as a fuel, and the shape still says what it is. */
export function markPaint(kind: Kind, stage: Stage = 'running', tint?: string): MarkPaint {
  const color = tint ?? KINDS[kind].color;
  if (kind === 'unknown' || stage === 'resting') return { fill: MARK_EDGE, stroke: tint ?? KINDS.unknown.color, width: 1.6, hasCore: false };
  if (kind === 'rival') return { fill: MARK_EDGE, stroke: color, width: 2.4, hasCore: false };
  if (stage === 'running') return { fill: color, stroke: MARK_EDGE, width: 1.4, hasCore: false };
  return { fill: MARK_EDGE, stroke: color, width: 2, hasCore: stage === 'building' };
}
/**
 * The name of a mark's picture on the map. Not the bare kind: map styles bring pictures of their own, OpenFreeMap one called
 * `industry`, and an app that asks hasImage() first would draw that one. `tint` is the name of the tint, such as a fuel.
 */
export const markImageId = (kind: Kind, stage: Stage = 'running', tint?: string): string => ['std-mark', kind, stage, ...(tint ? [tint] : [])].join('-');
/** A mark as SVG, the same picture the map draws. */
export function markSvg(kind: Kind, stage: Stage = 'running', tint?: string): string {
  if (KINDS[kind].on === 'line') {
    const dash = STAGE_DASH[stage];
    return `<path d="M1 10H19" fill="none" stroke="${tint ?? KINDS[kind].color}" stroke-width="2.6"${dash ? ` stroke-dasharray="${dash.map((n) => +(n * 1.6).toFixed(2)).join(' ')}"` : ''}/>`;
  }
  const { fill, stroke, width, hasCore } = markPaint(kind, stage, tint);
  const { path } = KINDS[kind];
  return `<path d="${path}" fill="none" stroke="${MARK_EDGE}" stroke-width="${width + 2}" stroke-linejoin="round"/><path d="${path}" fill="${fill}" stroke="${stroke}" stroke-width="${width}" stroke-linejoin="round"/>${hasCore ? `<circle cx="10" cy="10" r="${MARK_CORE}" fill="${stroke}"/>` : ''}`;
}

/**
 * Something is broken or in danger. The red of STATUS_COLORS.bad is nearly the cable's for some colour blind readers, so on a
 * map an alert is redder and carries an exclamation mark. Use it for nothing else, and name it in the legend (alertRow).
 */
export const ALERT = { label: '끊김·경보', color: '#ff0033', ink: '#ffffff', edge: MARK_EDGE } as const;
/** The bar and the dot of the exclamation mark, in the box of 20. */
const ALERT_INK = 'M10 5.6V10.6M10 13.6V13.7';
export const alertSvg = (): string => `<path d="${CIRCLE}" fill="${ALERT.color}" stroke="${ALERT.edge}" stroke-width="2" transform="translate(10 10) scale(1.2) translate(-10 -10)"/><path d="${ALERT_INK}" fill="none" stroke="${ALERT.ink}" stroke-width="2.2" stroke-linecap="round"/>`;

/** What the reader has picked: a ring round the mark, white because every colour already means a kind. On a map with the rings
 * of relation.ts use pickedLayer() instead: there a white ring means something else. */
export const PICKED_RING = { color: '#ffffff', edge: MARK_EDGE, width: 2, radius: 13 } as const;

/** Several of the app's own places as one disc with their number. */
export const GROUP_DISC = { color: MAIN_COLOR, edge: MARK_EDGE, edgeWidth: 1.5, text: MARK_EDGE, textSize: 12, radius: { one: 9.4, ten: 13 } } as const;
export function groupRadius(count: number): number {
  const { one, ten } = GROUP_DISC.radius;
  return one + ((ten - one) * (Math.min(10, Math.max(1, count)) - 1)) / 9;
}

/** Lines lie on a dark edge. On a photo it is wider: a brown line sinks into bare ground. Pixels on each side. */
export const LINE_EDGE = { map: 1, photo: 2.2 } as const;
export const LINE_WIDTH = { gasPipe: 2, oilPipe: 2, powerLine: 1.6, cable: 1.6 } as const;
export type LineKind = keyof typeof LINE_WIDTH;
export interface LineLook { edge: Record<string, unknown>; line: Record<string, unknown> }
/** MapLibre paint for the edge layer, which goes under all lines, and the line itself. `edgeWidth` may be Basemap.overPhoto(). */
export function linePaint(kind: LineKind, stage: Stage = 'running', { edge = LINE_EDGE.map, width = LINE_WIDTH[kind], tint }: { edge?: number; width?: number; tint?: string } = {}): LineLook {
  const dash = STAGE_DASH[stage];
  return {
    edge: { 'line-color': MARK_EDGE, 'line-width': width + 2 * edge, 'line-opacity': 0.75 },
    line: { 'line-color': tint ?? KINDS[kind].color, 'line-width': width, ...(dash && { 'line-dasharray': [...dash] }) },
  };
}

/**
 * The second layer: distinctions inside one kind. The shape stays that of the kind; hand the colour over as `tint`.
 * Each set separates within itself, for colour blindness too.
 */
export const POWER_FUEL = {
  gas: { label: '가스', color: KINDS.gas.color }, coal: { label: '석탄', color: '#e6a812' }, oil: { label: '석유', color: '#9e5bf3' },
  nuclear: { label: '원자력', color: '#c787c6' }, hydro: { label: '수력', color: '#6a7da3' }, wind: { label: '풍력', color: '#bcebed' },
  solar: { label: '태양광', color: '#f8f27f' }, biomass: { label: '바이오', color: '#879b5e' }, geothermal: { label: '지열', color: '#f96102' },
} as const;
/** One yellow in four steps; the width grows with the voltage as well. */
export const VOLTAGE = [
  { kv: 66, color: '#8d8a4c', width: 1 }, { kv: 154, color: '#b3b05f', width: 1.4 }, { kv: 345, color: '#d7d46f', width: 1.9 }, { kv: 765, color: '#f7f57f', width: 2.6 },
] as const;
/** The cable kind, brighter and wider where it lands in the reader's own country. */
export const CABLE_HOME = { color: '#ffb3a3', width: 2.4 } as const;
/** Suppliers told apart on one map, where a single colour for rivals would hide which one it is. The app's own is MAIN_COLOR. */
export const SUPPLIER_COLORS = { first: '#31adfe', second: '#eaa90b', third: KINDS.rival.color, inhouse: '#7771fc', other: '#b9c0e0' } as const;
export const SEA_MARKS = { shipyard: { label: '조선소', color: '#ffb5e0' }, activity: { label: '항만 활동', color: '#738d94' }, coalPort: { label: '석탄 터미널', color: '#b87a08' } } as const;
/** Rising and falling, good and bad. Good is as green as the main colour, so it never stands without its arrow, sign or word. */
export const STATUS_COLORS = { good: '#4ade80', warn: '#e0af68', bad: '#f7768e' } as const;

/** The dark ground under the marks: quiet, so that whatever stands on it is what one sees first. For the app's own vector style. */
export const GROUND = { land: '#1a2438', water: '#0a101d', road: '#2b3853' } as const;
/** What a filter leaves out, where the reader asks to see it all the same. */
export const FAINT = 0.12;
/** To what the reader has picked, for freeCamera().go(). */
export const MOVE_MS = 900;
/** Main routes at sea, drawn as a sketch: a thin line in a wide faint band. Widths at the zooms 1 and 8. */
export const SEA_LANE = { color: '#cdd6f4', line: { width: [1, 2.5], opacity: 0.6 }, band: { width: [5, 14], opacity: 0.1 } } as const;
/** Gas compressor stations are the mark of gas, but smaller, as there are many: sizes at the zooms 4.5, 6 and 10. */
export const COMPRESSOR_SIZE = [0.4, 0.5, 0.85] as const;
/** Ships that carry no cargo: the grey of what one need not look at. */
export const OTHER_SHIP_COLOR = KINDS.unknown.color;

export interface LegendRow { id: string; label: string; /** The inside of an <svg viewBox="0 0 20 20">. */ svg: string }
/** The rows of a legend for what is on the map, always in the order of the table. `words` are the app's own names for them. */
export function legendRows(shown: Iterable<Kind>, words: Partial<Record<Kind, string>> = {}): LegendRow[] {
  const wanted = new Set(shown);
  return KIND_IDS.filter((id) => wanted.has(id)).map((id) => ({ id, label: words[id] ?? KINDS[id].label, svg: markSvg(id) }));
}
/** Put it into the legend whenever an alert can be on the map. */
export const alertRow = (): LegendRow => ({ id: 'alert', label: ALERT.label, svg: alertSvg() });
export function stageRows(kind: Kind): LegendRow[] {
  return STAGE_IDS.map((id) => ({ id, label: STAGES[id], svg: markSvg(kind, id) }));
}
