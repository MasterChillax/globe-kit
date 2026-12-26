import { MARK_BOX, MARK_EDGE, STAGE_DASH, type Stage } from './look';

/**
 * Pictures that say what a thing is. One mark carries four meanings that never mix: the picture says what it is, the colour
 * which branch it belongs to, the filling how far it is, and a ring round it (relation.ts) what it is to the reader.
 * All of them were drawn for this kit, in a box of 20, for 14 pixels in a list and 10 on a map: few parts, no letters.
 */
export const FAMILIES = {
  power: { label: '전력', color: '#f7f57f' },
  fuel: { label: '가스·석유', color: '#41aaf9' },
  industry: { label: '산업', color: '#dcb4ff' },
  sea: { label: '항만·바다', color: '#a0ebff' },
  data: { label: '통신·데이터', color: '#ff816b' },
  other: { label: '그 밖', color: '#c9c9c9' },
} as const satisfies Record<string, { label: string; color: string }>;
export type Family = keyof typeof FAMILIES;
export const FAMILY_IDS = Object.keys(FAMILIES) as Family[];

/** `body` is filled or outlined by the stage, `holes` are cut out of a filled body, `lines` are always drawn. `half`: the height a half-filled body is filled up to, where the middle of the box is not the middle of the body. */
interface Drawing { label: string; family: Family; body: string; holes?: string; lines?: string; half?: number }

const disc = (x: number, y: number, r: number): string => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;
const box = (x: number, y: number, w: number, h: number): string => `M${x} ${y}h${w}v${h}h${-w}Z`;
const wave = (x: number, y: number, count: number): string => `M${x} ${y}q1.5 -2 3 0${'t3 0'.repeat(count - 1)}`;
const steam = (x: number, y: number): string => `M${x} ${y}q2 1.5 0 3t0 3`;
const at = (x: number, y: number, angle: number, radius: number): string => {
  const a = (angle * Math.PI) / 180;
  return `${(x + radius * Math.sin(a)).toFixed(2)} ${(y - radius * Math.cos(a)).toFixed(2)}`;
};
/** The same corners, told as [angle, radius], turned round a middle. */
const turned = (x: number, y: number, times: number, corners: readonly (readonly [number, number])[]): string =>
  Array.from({ length: times }, (_, i) => `M${corners.map(([angle, radius]) => at(x, y, angle + (i * 360) / times, radius)).join('L')}Z`).join('');
const sector = (angle: number): string => `M${at(10, 10, angle - 30, 3.1)}L${at(10, 10, angle - 30, 8.8)}A8.8 8.8 0 0 1 ${at(10, 10, angle + 30, 8.8)}L${at(10, 10, angle + 30, 3.1)}A3.1 3.1 0 0 0 ${at(10, 10, angle - 30, 3.1)}Z`;
const petal = (angle: number): string => `M${at(10, 10, angle, 2.2)}Q${at(10, 10, angle - 34, 8.6)} ${at(10, 10, angle + 6, 8.8)}Q${at(10, 10, angle + 44, 8.2)} ${at(10, 10, angle + 40, 5.4)}Z`;
const DROP = 'M10 2C13 6.2 15.6 8.8 15.6 12.2A5.6 5.6 0 0 1 4.4 12.2C4.4 8.8 7 6.2 10 2Z';

export const ICONS = {
  // Power
  'power-plant': { label: '발전소', family: 'power', body: 'M12.2 1.6L3.8 11.6H8.8L7 18.4L16.2 8H11Z' },
  'gas-power': { label: '가스 발전', family: 'power', body: 'M10.6 1.6C11 5 16 7 16 12.2A6 6 0 0 1 4 12.2C4 9.6 5.4 8.2 6.4 6.4C6.9 8 7.4 8.7 8.2 9C7.8 6.2 8.8 3.4 10.6 1.6Z', holes: 'M10.2 10.6C11.4 12.2 12.6 13 12.6 14.4A2.5 2.5 0 0 1 7.6 14.4C7.6 13 9.4 12.4 10.2 10.6Z' },
  'combined-cycle': { label: '복합발전', family: 'power', body: 'M2 8.8L8.6 11.8V14.8L2 17.8ZM18 8.8L11.4 11.8V14.8L18 17.8Z', lines: `M8 13.3H12${steam(6.6, 1.8)}${steam(12.4, 1.8)}`, half: 13.3 },
  'gas-turbine': { label: '단순 가스터빈', family: 'power', body: 'M2 3.4L8.4 7.8V12.2L2 16.6ZM18 3.4L11.6 7.8V12.2L18 16.6Z', lines: 'M8 10H12' },
  engine: { label: '엔진', family: 'power', body: `${box(4.6, 1.8, 10.8, 6.8)}${disc(10, 15, 3.6)}`, holes: `${box(4.6, 4.2, 10.8, 1.3)}${disc(10, 15, 1.3)}`, lines: 'M10 8.6V11.6', half: 8.8 },
  'steam-turbine': { label: '증기터빈 발전', family: 'power', body: `${box(2.4, 9.7, 2.7, 4.6)}${box(6.4, 8.2, 2.7, 7.6)}${box(10.4, 6.6, 2.7, 10.8)}${box(14.4, 5.0, 2.7, 14)}${box(0.8, 11, 18.4, 2)}`, lines: `${steam(3.6, 1.4)}${steam(7.8, 0.8)}`, half: 12 },
  coal: { label: '석탄 발전', family: 'power', body: `M2 8.4H18L15.8 14H4.2ZM4 7L5.4 4L8 4.6L9.4 2L12.4 2.8L13.2 4.8L15.2 4.6L16 7Z${disc(6.6, 16.6, 1.9)}${disc(13.4, 16.6, 1.9)}`, half: 8 },
  oil: { label: '석유 발전', family: 'power', body: 'M4.8 2H15.2V6H16.4V8H15.2V12H16.4V14H15.2V18H4.8V14H3.6V12H4.8V8H3.6V6H4.8Z', holes: 'M10 5.6C11.6 8 12.8 9.4 12.8 11.2A2.8 2.8 0 0 1 7.2 11.2C7.2 9.4 8.4 8 10 5.6Z' },
  nuclear: { label: '원자력', family: 'power', body: `${sector(60)}${sector(180)}${sector(300)}${disc(10, 10, 1.9)}` },
  hydro: { label: '수력', family: 'power', body: 'M2.4 2.6H7.4L11.4 17.8H2.4Z', lines: `${wave(10.4, 8.4, 3)}${wave(12.4, 12.6, 2)}${wave(13.6, 16.8, 2)}` },
  wind: { label: '풍력', family: 'power', body: `${turned(10, 7.8, 3, [[70, 1], [16, 3.4], [2, 7.2], [-6, 7], [-50, 1.2]])}${disc(10, 7.8, 1.3)}`, lines: 'M10 9.4V18.4', half: 7.8 },
  solar: { label: '태양광', family: 'power', body: 'M4.8 3.4H9.3V7.6H3.7ZM10.7 3.4H15.2L16.3 7.6H10.7ZM3.4 9H9.3V13.4H2.2ZM10.7 9H16.6L17.8 13.4H10.7Z', lines: 'M10 13.4V17.6M6.4 17.8H13.6' },
  'solar-thermal': { label: '태양열 발전', family: 'power', body: disc(10, 7.4, 3), lines: 'M10 1.2V2.2M4.8 3L5.6 3.8M15.2 3L14.4 3.8M1.6 9.6A8.6 8.6 0 0 0 18.4 9.6M10 15.6V18.8M5.6 18.8H14.4', half: 7.4 },
  biomass: { label: '바이오 발전', family: 'power', body: 'M17.4 2.4C8.4 2.4 3.4 6 3.4 11.4C3.4 14.6 5.8 16.6 8.8 16.6C14.8 16.6 17.4 10.6 17.4 2.4Z', holes: 'M5.8 14L12.6 6.4L13.7 7.4L7 15.2Z', lines: 'M2.6 18.2L5.4 15' },
  waste: { label: '폐기물 발전', family: 'power', body: 'M3 4.2H7.4V2H12.6V4.2H17V6.6H3ZM4.4 8H15.6L14.6 18H5.4Z', holes: `${box(7.2, 9.8, 1.5, 6.2)}${box(11.3, 9.8, 1.5, 6.2)}` },
  geothermal: { label: '지열 발전', family: 'power', body: `${box(1.4, 11, 6.2, 7.2)}${box(12.4, 11, 6.2, 7.2)}`, lines: `M10 18V12q-2 -1.7 0 -3.4t0 -3.4t0 -3.4${steam(4.8, 2.8)}${steam(15.2, 2.8)}`, half: 14.6 },
  substation: { label: '변전소', family: 'power', body: 'M10 1.8L18 8.2V17.8H2V8.2Z', holes: 'M11.4 5.8L6.4 12H9.4L8.4 16.4L13.8 10H10.7Z' },
  // Gas and oil
  'lng-terminal': { label: 'LNG 터미널', family: 'fuel', body: 'M2.6 8.4C2.6 4.4 5.8 2.4 10 2.4S17.4 4.4 17.4 8.4ZM2.6 9.8H17.4V17.8H2.6Z' },
  'gas-storage': { label: '가스 저장소', family: 'fuel', body: disc(10, 8, 6.2), holes: box(3.4, 7.3, 13.2, 1.5), lines: 'M5.4 13L4.2 18.2M10 14.8V18.2M14.6 13L15.8 18.2' },
  'gas-processing': { label: '가스 처리', family: 'fuel', body: 'M2 3H18V5.4L12.2 11.4V15.6L7.8 18.2V11.4L2 5.4Z' },
  compressor: { label: '압축기지', family: 'fuel', body: 'M10 8.2L5.8 4.2H8.6V1.4H11.4V4.2H14.2ZM10 11.8L14.2 15.8H11.4V18.6H8.6V15.8H5.8Z', lines: 'M2.6 10H17.4' },
  refinery: { label: '정유', family: 'fuel', body: 'M2.4 9.4A1.9 1.9 0 0 1 6.2 9.4V18H2.4ZM7.8 4.4A2.2 2.2 0 0 1 12.2 4.4V18H7.8ZM14 11.4H17.4V18H14ZM15.8 4C16.2 6 17.8 6.6 17.8 8.4A2.1 2.1 0 0 1 13.6 8.4C13.6 6.6 15.4 6 15.8 4Z', holes: `${box(7.8, 6.8, 4.4, 1.2)}${box(7.8, 11, 4.4, 1.2)}` },
  'oil-field': { label: '유전·가스전', family: 'fuel', body: `M4.6 2.2C1.6 3.4 .8 7 2 10.4L5 9.4L5.4 7.4L15 5.2V11.2H18.6V2.4L6 4.6Z`, lines: 'M10.4 6.6L6.6 17.4M10.4 6.6L14.2 17.4M2.8 10V17.4M1.4 18H17.6', half: 6 },
  'oil-platform': { label: '해상 유전·가스', family: 'fuel', body: `M8.8 1.4H11.2L13.4 7.4H6.6Z${box(2.4, 7.8, 15.2, 3)}`, lines: `M5 10.8V15M10 10.8V15M15 10.8V15${wave(1, 17.8, 6)}`, half: 7.6 },
  'coal-terminal': { label: '석탄 터미널', family: 'fuel', body: `M3 6.4H17L15.2 10.4H4.8ZM4.8 5.2L6 2.8L8.2 3.2L9.6 1.2L12 1.8L12.8 3.4L14.4 3.2L15.2 5.2Z${disc(7, 12.6, 1.5)}${disc(13, 12.6, 1.5)}`, lines: wave(1, 17.6, 6), half: 6 },
  // Industry
  factory: { label: '산업단지', family: 'industry', body: 'M2 17.8V7.2L6.6 10.2V7.2L11.2 10.2V7.2L13.8 9V2.2H17.8V17.8Z', holes: `${box(4.6, 12.6, 2.4, 2.4)}${box(8.8, 12.6, 2.4, 2.4)}${box(13, 12.6, 2.4, 2.4)}` },
  petrochemical: { label: '석유화학', family: 'industry', body: 'M7 1.8H13V4H12.2V7.8L17.4 16.2A1.2 1.2 0 0 1 16.4 18H3.6A1.2 1.2 0 0 1 2.6 16.2L7.8 7.8V4H7Z', holes: 'M8 10.4H12L13 12H7Z' },
  hydrogen: { label: '수소·암모니아', family: 'industry', body: `${disc(5.6, 7.4, 3.8)}${disc(14.6, 7.4, 3.8)}${disc(10, 15, 3.4)}`, lines: 'M5.6 7.4H14.6L10 15Z' },
  'carbon-capture': { label: '탄소 포집', family: 'industry', body: 'M5.4 10.6A3.5 3.5 0 0 1 5.2 3.8A4.8 4.8 0 0 1 14.2 3.6A3.6 3.6 0 0 1 14.8 10.6ZM8.5 12H11.5V14.4H14.2L10 18.8L5.8 14.4H8.5Z' },
  'air-separation': { label: '공기 분리', family: 'industry', body: 'M4.8 10A5.2 5.2 0 0 1 8.7 5V3.4H11.3V5A5.2 5.2 0 0 1 15.2 10V18.2H4.8Z', holes: box(4.8, 10.4, 10.4, 1.6), lines: 'M6.8 2H13.2' },
  steel: { label: '제철', family: 'industry', body: 'M1.6 5H6V3.4H18.4V6.2C15 6.8 13 8.4 13 11.2C13 12.8 15.8 13 15.8 14.6V17H5.2V14.6C5.2 13 8 12.8 8 11.2C8 10 7 9.8 5.6 9.4C3.4 8.8 1.8 7.4 1.6 5Z' },
  cement: { label: '시멘트', family: 'industry', body: `M1.8 6.4L4.6 3.2L10.2 4.4L11.8 10.4H3.6ZM1.6 11.8H12.6V6H15.8L18.6 9.8V14.6H1.6Z${disc(5.4, 16.4, 2.2)}${disc(14.6, 16.4, 2.2)}`, half: 11.2 },
  // Sea
  port: { label: '항만', family: 'sea', body: 'M10 1.2A2.9 2.9 0 0 1 11.3 6.7V7.6H14.2V9.8H11.3V15.2C12.9 14.9 14.2 14.1 15 13L13.4 12.1L18 9.6V15L16.7 14.2C15.2 16.7 12.7 18.2 10 18.6C7.3 18.2 4.8 16.7 3.3 14.2L2 15V9.6L6.6 12.1L5 13C5.8 14.1 7.1 14.9 8.7 15.2V9.8H5.8V7.6H8.7V6.7A2.9 2.9 0 0 1 10 1.2Z', holes: disc(10, 4, 1.2) },
  'port-terminal': { label: '항만 터미널', family: 'sea', body: `${box(1.4, 4.6, 17.2, 2.4)}${box(10.6, 7, 2.2, 11)}${box(16, 7, 2.2, 11)}${box(2, 10.4, 6.6, 4)}`, lines: 'M5.3 7V10.4M11.6 4.6L14 1.6L17 4.6', half: 7 },
  containers: { label: '컨테이너 기항', family: 'sea', body: `${box(1.6, 10.8, 7.8, 6.4)}${box(10.6, 10.8, 7.8, 6.4)}${box(6, 3.2, 8, 6.4)}`, holes: `${box(3.9, 12.4, 1, 3.2)}${box(6.1, 12.4, 1, 3.2)}${box(12.9, 12.4, 1, 3.2)}${box(15.1, 12.4, 1, 3.2)}${box(8.4, 4.8, 1, 3.2)}${box(10.6, 4.8, 1, 3.2)}` },
  shipyard: { label: '조선소', family: 'sea', body: 'M1.2 9.6H5.4V7.4H9V9.6H18.8L15.6 15.4H4.2ZM12.6 5.4L12.9 2.8A3.3 3.3 0 0 1 15.4 1L14.6 3.2L16 4L17.8 2.4A3.3 3.3 0 0 1 14.8 6.6L12.6 8.4H10.4V7.4Z', lines: 'M6 15.4V18.4M10 15.4V18.4M14 15.4V18.4M3 18.6H17', half: 9.6 },
  /** Seen from above with the bow up, so that a map can turn it to its course. */
  ship: { label: '배', family: 'sea', body: 'M10 .8C12.8 3 14.6 5.6 14.6 8.4V18.6H5.4V8.4C5.4 5.6 7.2 3 10 .8Z', holes: `${box(7.2, 7, 5.6, 1.6)}${box(7.2, 10, 5.6, 1.6)}${box(7.2, 14.4, 5.6, 2.4)}` },
  boat: { label: '그 밖의 배', family: 'other', body: 'M9.2 1.4V11H2.8ZM10.8 4.4L16.4 11H10.8ZM1.8 12.6H18.2L15.4 17.8H4.6Z', half: 12 },
  // Data
  'data-centre': { label: '데이터센터', family: 'data', body: `${box(2.6, 2.2, 14.8, 4.4)}${box(2.6, 7.8, 14.8, 4.4)}${box(2.6, 13.4, 14.8, 4.4)}`, holes: `${disc(14.2, 4.4, 1)}${disc(14.2, 10, 1)}${disc(14.2, 15.6, 1)}` },
  'internet-exchange': { label: '인터넷 교환소', family: 'data', body: `${disc(10, 10, 3)}${disc(3.9, 3.9, 2.3)}${disc(16.1, 3.9, 2.3)}${disc(3.9, 16.1, 2.3)}${disc(16.1, 16.1, 2.3)}`, lines: 'M3.9 3.9L16.1 16.1M16.1 3.9L3.9 16.1' },
  'cable-landing': { label: '케이블 상륙지', family: 'data', body: 'M1 5.2L5.4 1.4L9.8 5.2V10.6H1Z', holes: box(4.2, 6.4, 2.4, 4.2), lines: `M9.8 8H14.6V12.4${wave(1, 14.2, 6)}${wave(1, 18, 6)}`, half: 6 },
  // Land and what is told of a place
  school: { label: '학교', family: 'other', body: 'M10 3L19 7.4L10 11.8L1 7.4ZM4.4 10.8L10 13.6L15.6 10.8V14.8C13.6 17 6.4 17 4.4 14.8Z', lines: 'M17.8 8.4V15', half: 11 },
  site: { label: '자리', family: 'other', body: 'M10 1.4A6.6 6.6 0 0 1 16.6 8C16.6 12.2 10 18.8 10 18.8S3.4 12.2 3.4 8A6.6 6.6 0 0 1 10 1.4Z', holes: disc(10, 8, 2.5) },
  flood: { label: '홍수', family: 'other', body: 'M10 1.6L17.4 7.8H15.4V11H4.6V7.8H2.6Z', lines: `${wave(1, 14.4, 6)}${wave(1, 18, 6)}`, half: 7 },
  score: { label: '점수', family: 'other', body: 'M3.4 3.4H7V1.4H13V3.4H16.6V18.4H3.4Z', holes: `M5.4 7.6L6.4 6.6L7.5 7.7L9.6 5.6L10.6 6.6L7.5 9.7ZM5.4 13.2L6.4 12.2L7.5 13.3L9.6 11.2L10.6 12.2L7.5 15.3Z${box(11.6, 7, 3.2, 1.5)}${box(11.6, 12.6, 3.2, 1.5)}` },
  fan: { label: '공기로 식힘', family: 'other', body: `${[0, 90, 180, 270].map(petal).join('')}${disc(10, 10, 1.7)}` },
  drop: { label: '물로 식힘', family: 'other', body: DROP },
  condenser: { label: '공랭식 복수기', family: 'other', body: 'M10 .8L18.8 13.2H15.6L10 5.4L4.4 13.2H1.2ZM10 16.4C7.6 14.6 3 14.6 2 16.8C3 19 7.6 19 10 17.2C12.4 19 17 19 18 16.8C17 14.6 12.4 14.6 10 16.4Z', lines: 'M10 9.4V13.6' },
  cooler: { label: '공랭식 열교환기', family: 'other', body: 'M3 1.4H17A1.6 1.6 0 0 1 18.6 3V17A1.6 1.6 0 0 1 17 18.6H3A1.6 1.6 0 0 1 1.4 17V3A1.6 1.6 0 0 1 3 1.4Z', holes: 'M9.2 8.6C6.6 7.4 6.6 4 9.4 3.4C12 3.2 12.2 6 10.8 8.6ZM11.4 9.2C12.6 6.6 16 6.6 16.6 9.4C16.8 12 14 12.2 11.4 10.8ZM10.8 11.4C13.4 12.6 13.4 16 10.6 16.6C8 16.8 7.8 14 9.2 11.4ZM8.6 10.8C7.4 13.4 4 13.4 3.4 10.6C3.2 8 6 7.8 8.6 9.2Z' },
  radiator: { label: '라디에이터', family: 'other', body: `${box(1.8, 3, 3, 14)}${box(6.3, 3, 3, 14)}${box(10.8, 3, 3, 14)}${box(15.2, 3, 3, 14)}`, lines: 'M2 5.6H18M2 14.4H18' },
  'closed-loop': { label: '유기 매체 응축기', family: 'other', body: 'M12.6 .8L18.2 3.8L12.8 7ZM7.4 19.2L1.8 16.2L7.2 13ZM10 6.4C11.4 8.3 12.5 9.4 12.5 11A2.5 2.5 0 0 1 7.5 11C7.5 9.4 8.6 8.3 10 6.4Z', lines: 'M13 3.8A6.9 6.9 0 0 0 3.2 10.6M7 16.2A6.9 6.9 0 0 0 16.8 9.4' },
  helmet: { label: '짓는 중', family: 'other', body: `M2.8 13A7.2 7.2 0 0 1 17.2 13ZM8.2 2.8H11.8V7H8.2Z${box(1, 14.4, 18, 3)}`, holes: `${box(6, 8.4, 1.3, 4.6)}${box(12.7, 8.4, 1.3, 4.6)}`, half: 13 },
  plan: { label: '계획', family: 'other', body: 'M2.6 1.6H11L14.8 5.4V8.4L8.4 14.8V18.4H2.6ZM17 8.6L19.2 10.8L12.8 17.2L9.8 18.4L10.8 15Z', holes: `${box(5, 5.6, 5.2, 1.5)}${box(5, 9, 4.4, 1.5)}` },
  part: { label: '일부', family: 'other', body: 'M8.8 3.2A7.8 7.8 0 1 0 16.8 11.2H8.8Z', lines: 'M12 1.8A6.4 6.4 0 0 1 18.2 8H12Z' },
  nameless: { label: '이름 모름', family: 'other', body: disc(10, 10, 8.4), holes: `M6.3 8A3.7 3.7 0 1 1 11.9 11.1Q11.1 11.6 11.1 12.5H8.9Q8.9 10.5 10.4 9.5A1.7 1.7 0 1 0 8.4 8Z${box(8.9, 13.7, 2.2, 2.2)}` },
  gavel: { label: '겨루기', family: 'other', body: `M8.2 1.6L14.4 7.8L10.6 11.6L4.4 5.4Z${box(1.6, 15.8, 10, 2.8)}`, lines: 'M12 9.2L18 15.2' },
  kin: { label: '한 집안', family: 'other', body: `${box(6.8, 1.6, 6.4, 5.2)}${box(1.4, 13, 6.4, 5.2)}${box(12.2, 13, 6.4, 5.2)}`, lines: 'M10 6.8V10M4.6 13V10H15.4V13' },
  place: { label: '시설', family: 'other', body: disc(10, 10, 5) },
} as const satisfies Record<string, Drawing>;
export type Icon = keyof typeof ICONS;
export const ICON_IDS = Object.keys(ICONS) as Icon[];

/** A small sign in the corner: what parts a layer from the wider one whose picture it takes over. In a box of 8. */
export const BADGES = {
  out: 'M4 .8L7 4H5.1V7.2H2.9V4H1Z',
  in: 'M4 7.2L1 4H2.9V.8H5.1V4H7Z',
  power: 'M4.9 .6L1.4 4.6H3.6L2.9 7.4L6.6 3.3H4.4Z',
  star: 'M4 .4L5.1 2.9L7.8 3.1L5.7 4.9L6.4 7.6L4 6.1L1.6 7.6L2.3 4.9L.2 3.1L2.9 2.9Z',
  drop: 'M4 .6C5.4 2.6 6.6 3.7 6.6 5A2.6 2.6 0 0 1 1.4 5C1.4 3.7 2.6 2.6 4 .6Z',
  tick: 'M.8 4.2L2.2 2.8L3.4 4L6 1.4L7.4 2.8L3.4 6.8Z',
  cross: 'M1 2.2L2.2 1L4 2.8L5.8 1L7 2.2L5.2 4L7 5.8L5.8 7L4 5.2L2.2 7L1 5.8L2.8 4Z',
  pause: 'M1.4 1H3.3V7H1.4ZM4.7 1H6.6V7H4.7Z',
  stop: 'M1.4 1.4H6.6V6.6H1.4Z',
  tag: 'M.8 .8H4.2L7.4 4L4 7.4L.8 4.2Z',
  home: 'M4 .6L7.8 4H6.6V7.2H1.4V4H.2Z',
  tool: 'M4.6 3L4.8 1.2A2.4 2.4 0 0 1 6.4 .8L5.8 2.2L7.2 1.6A2.5 2.5 0 0 1 4.4 4.8L2.2 7.4L.6 5.8L3.2 3.6Z',
  flag: 'M1.4 .6H2.6V1H7L5.8 2.8L7 4.6H2.6V7.4H1.4Z',
  open: 'M4 .8A3.2 3.2 0 1 0 4 7.2A3.2 3.2 0 1 0 4 .8ZM4 2.6A1.4 1.4 0 1 1 4 5.4A1.4 1.4 0 1 1 4 2.6Z',
  link: 'M.6 4A2 2 0 0 1 4 2.6A2 2 0 1 1 4 5.4A2 2 0 0 1 .6 4Z',
} as const;
export type Badge = keyof typeof BADGES;
export const BADGE_IDS = Object.keys(BADGES) as Badge[];

/**
 * Lines: the build parts one from another as well as the colour, and the dashes stay free to say how far it is.
 * plain: one line; double: two side by side; ticks: short strokes across; beads: dots on it; arrows: heads along it; band: a thin line in a wide faint one.
 */
export const ROUTES = {
  'gas-pipe': { label: '가스관', family: 'fuel', color: FAMILIES.fuel.color, build: 'plain' },
  'oil-pipe': { label: '송유관', family: 'fuel', color: '#b96d14', build: 'double' },
  'power-line': { label: '송전선', family: 'power', color: FAMILIES.power.color, build: 'ticks' },
  cable: { label: '해저 케이블', family: 'data', color: FAMILIES.data.color, build: 'beads' },
  flow: { label: '흐름', family: 'data', color: '#ffb3a3', build: 'arrows' },
  'sea-lane': { label: '항로', family: 'sea', color: '#cdd6f4', build: 'band' },
} as const satisfies Record<string, { label: string; family: Family; color: string; build: 'plain' | 'double' | 'ticks' | 'beads' | 'arrows' | 'band' }>;
export type Route = keyof typeof ROUTES;
/** MapLibre paint of the second layer over a line that gives it its build; null where the line itself is enough. From BUILD_ZOOM on: from afar there is only colour. */
export const BUILD_ZOOM = 4;
/** Arrows are no paint: an app that shows a flow moves its own dots along the line. */
export function buildPaint(route: Route, color: string = ROUTES[route].color): { paint: Record<string, unknown>; cap: 'butt' | 'round' } | null {
  switch (ROUTES[route].build) {
    case 'ticks': return { paint: { 'line-color': color, 'line-width': 7, 'line-dasharray': [0.2, 3.4] }, cap: 'butt' };
    case 'beads': return { paint: { 'line-color': color, 'line-width': 5, 'line-dasharray': [0.01, 6] }, cap: 'round' };
    case 'double': return { paint: { 'line-color': MARK_EDGE, 'line-width': 1.2 }, cap: 'butt' };
    case 'band': return { paint: { 'line-color': color, 'line-width': 11, 'line-opacity': 0.28 }, cap: 'butt' };
    default: return null;
  }
}

export interface IconLook { stage?: Stage; badge?: Badge; /** In place of the colour of the branch, where a colour tells something else for the moment. */ color?: string; /** The colour of a ring round it, where the ring has to come with the picture: in a list, or on a map with thousands of them. */ ring?: string }
/** One stroke or area of a picture. Of a layer with `from`, only what lies below that height is drawn. */
export interface IconPart { path: string; fill?: string; stroke?: string; width?: number; from?: number; shift?: readonly [number, number, number] }

const EDGE = 2.4;
const STROKE = 1.9;
const OUTLINE = 1.5;
/** Under a hollow picture: over sand and concrete a thin outline needs more dark round it than a full shape. */
const HOLLOW_EDGE = 5;
const RESTING = '#878391';
const CORNER = { at: 10, disc: 6, scale: 1.3 } as const;
/** A ring in a picture leaves this much of it: 10 pixels of 16. */
const RINGED = { scale: 0.64, radius: 10, width: 1.7 } as const;
const badgeParts = (badge: Badge, fill: string): IconPart[] => [
  { path: disc(CORNER.at + 4 * CORNER.scale, CORNER.at + 4 * CORNER.scale, CORNER.disc), fill: MARK_EDGE },
  { path: BADGES[badge], fill, shift: [CORNER.at, CORNER.at, CORNER.scale] },
];
/** What the map, the list and the legend all draw, from the bottom up. */
export function iconParts(icon: Icon, { ring, ...look }: IconLook = {}): IconPart[] {
  if (ring === undefined) return plainParts(icon, look);
  const { scale, radius, width } = RINGED;
  const aside = (MARK_BOX / 2) * (1 - scale);
  const circle = disc(MARK_BOX / 2, MARK_BOX / 2, radius);
  return [
    { path: circle, fill: MARK_EDGE },
    { path: circle, stroke: ring, width },
    // The badge keeps its size: inside the ring nobody could read it.
    ...plainParts(icon, look, false).map((part) => ({ ...part, shift: [aside, aside, scale] as const })),
    ...(look.badge ? badgeParts(look.badge, look.stage === 'resting' ? RESTING : '#ffffff') : []),
  ];
}
function plainParts(icon: Icon, { stage = 'running', badge, color: own }: Omit<IconLook, 'ring'>, isBadged = true): IconPart[] {
  const { body, holes, lines, family, half = MARK_BOX / 2 } = ICONS[icon] as Drawing;
  const color = stage === 'resting' ? RESTING : own ?? FAMILIES[family].color;
  const isFull = stage === 'running';
  return [
    { path: body, fill: MARK_EDGE, stroke: MARK_EDGE, width: isFull ? EDGE : HOLLOW_EDGE },
    ...(lines ? [{ path: lines, stroke: MARK_EDGE, width: STROKE + EDGE }, { path: lines, stroke: color, width: isFull ? STROKE : OUTLINE }] : []),
    ...(isFull ? [] : [{ path: body, fill: MARK_EDGE, stroke: color, width: OUTLINE }]),
    // What is cut out of the full picture is drawn in colour where the body is empty, so that it never loses what it says.
    ...(holes && !isFull ? [{ path: holes, fill: color }] : []),
    ...(isFull ? [{ path: body, fill: color }] : stage === 'building' ? [{ path: body, fill: color, from: half }] : []),
    ...(holes && isFull ? [{ path: holes, fill: MARK_EDGE }] : holes && stage === 'building' ? [{ path: holes, fill: MARK_EDGE, from: half }] : []),
    ...(badge && isBadged ? badgeParts(badge, stage === 'resting' ? RESTING : '#ffffff') : []),
  ];
}

/** Room for a badge and the dark edge on every side of the box of 20. */
export const ICON_MARGIN = 1.2;
/** How large a picture stands in a list, in CSS pixels, and the least height of its line. The same in every app. */
export const ICON_LIST_PX = 18;
export const ICON_LINE_PX = 24;
export const ICON_VIEW = `${-ICON_MARGIN} ${-ICON_MARGIN} ${MARK_BOX + 2 * ICON_MARGIN} ${MARK_BOX + 2 * ICON_MARGIN}`;
function partSvg({ path, fill = 'none', stroke, width, from, shift }: IconPart): string {
  const drawn = `<path d="${path}" fill="${fill}"${stroke ? ` stroke="${stroke}" stroke-width="${width}" stroke-linejoin="round" stroke-linecap="round"` : ''}/>`;
  // An inner <svg> cuts off what lies outside it, without an id that two pictures on one page would share.
  const cut = from === undefined ? drawn : `<svg x="0" y="${from}" width="${MARK_BOX}" height="${MARK_BOX - from}" viewBox="0 ${from} ${MARK_BOX} ${MARK_BOX - from}">${drawn}</svg>`;
  return shift ? `<g transform="translate(${shift[0]} ${shift[1]}) scale(${shift[2]})">${cut}</g>` : cut;
}
/** The inside of an <svg viewBox={ICON_VIEW}>. */
export const iconSvg = (icon: Icon, look: IconLook = {}): string => iconParts(icon, look).map(partSvg).join('');
/** Never the bare name: map styles bring pictures of their own, and hasImage() would find those. */
export const iconImageId = (icon: Icon, { stage = 'running', badge, color, ring }: IconLook = {}): string => ['std-icon', icon, stage, badge ?? '', color ?? '', ring ?? ''].join('/');

/** Classes of one kind of line, the lowest 1: so many strokes stand across it. */
export type Rank = 1 | 2 | 3 | 4;
/** Where no class is meant: the tower that carries the line. */
const TOWER = 'M10 1.6L5.4 18.4M10 1.6L14.6 18.4M4.4 6.4H15.6M7.4 11.4H12.6M8 11.4L13.6 17.6M12 11.4L6.4 17.6';
const TICKS: Readonly<Record<Rank, readonly number[]>> = { 1: [10], 2: [6.5, 13.5], 3: [3.7, 10, 16.3], 4: [2.5, 7.5, 12.5, 17.5] };
/** The sample of a line for a list, in ICON_VIEW as the pictures. */
export function routeSvg(route: Route, stage: Stage = 'running', { rank, badge }: { rank?: Rank | undefined; badge?: Badge | undefined } = {}): string {
  const { build, color: own } = ROUTES[route];
  const color = stage === 'resting' ? RESTING : own;
  const dash = STAGE_DASH[stage];
  const line = (stroke: string, width: number, more = '', path = 'M-1 10H21'): string => `<path d="${path}" fill="none" stroke="${stroke}" stroke-width="${width}"${more}/>`;
  const broken = dash ? ` stroke-dasharray="${dash.map((n) => +(n * 1.8).toFixed(2)).join(' ')}"` : '';
  const strokes = rank === undefined ? TOWER : TICKS[rank].map((x) => `M${x} 5V15`).join('');
  const wire = rank === undefined ? 'M-1 6.4H21' : undefined;
  const drawn = ((): string => {
    switch (build) {
      case 'double': return line(MARK_EDGE, 9.4) + line(color, 7, broken) + line(MARK_EDGE, 2.6);
      case 'ticks': return line(MARK_EDGE, 4.6, '', wire) + line(MARK_EDGE, 4, '', strokes) + line(color, 2, broken, wire) + line(color, rank === undefined ? 1.6 : 2, '', strokes);
      case 'beads': return line(MARK_EDGE, 4.6) + line(color, 2, broken) + [3.6, 10, 16.4].map((x) => `<circle cx="${x}" cy="10" r="2.7" fill="${color}" stroke="${MARK_EDGE}" stroke-width="1"/>`).join('');
      case 'arrows': return line(MARK_EDGE, 4.6) + line(color, 1.8, broken) + ['M4 5.4L10 10L4 14.6Z', 'M12 5.4L18 10L12 14.6Z'].map((d) => `<path d="${d}" fill="${color}" stroke="${MARK_EDGE}" stroke-width="1"/>`).join('');
      case 'band': return `<path d="M-1 10H21" fill="none" stroke="${color}" stroke-width="11" stroke-opacity=".28"/>${line(color, 1.6, broken)}`;
      default: return line(MARK_EDGE, 6.2) + line(color, 3.6, broken);
    }
  })();
  return drawn + (badge ? badgeParts(badge, stage === 'resting' ? RESTING : '#ffffff').map(partSvg).join('') : '');
}

/** Of five steps, how many are reached: for a scale, which is no kind of thing and so has no picture. */
export function stepsSvg(step: 0 | 1 | 2 | 3 | 4 | 5, color: string = FAMILIES.other.color): string {
  return Array.from({ length: 5 }, (_, i) => `<rect x="${1 + i * 3.8}" y="${14 - i * 3}" width="2.8" height="${4 + i * 3}" fill="${i < step ? color : MARK_EDGE}" stroke="${i < step ? color : RESTING}" stroke-width=".8"/>`).join('');
}
