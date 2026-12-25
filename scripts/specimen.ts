/**
 * The specimen: every ring, badge, disc and mark, on the dark ground and on a bright one, as pages of plain SVG. Places are
 * made up. Run `pnpm specimen <folder>` and look at it before a version is tagged.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  ALERT, GROUND, GROUP_DISC, groupRadius, KINDS, KIND_IDS, markSvg, MARK_EDGE, RINGS, RING_BOX, RING_GROUND, RING_IDS, ringRadius, ringStrokes, isOrderRing, SIDE_MARKS, STILL_PX, ringEdge,
  strokesSvg, type Kind, type Ring, type RingLook,
} from '../src/index';

const out = process.argv[2] ?? 'specimen';
/** Bright desert, bright cloud and dark sea, as they come in photos toned down for a map. */
const PHOTO = ['#9b8f76', '#a9a9a6', '#1b2a33'];
const NAMES: Record<Ring, string> = { own: 'A 지금 있음', record: 'A 기록뿐', tender: '열림', pending: '닫힘, 결과 전', coming: '예정', rival: 'B' };
const LOOKS: [string, RingLook][] = [['', {}], ['별', { isLikely: true }], ['빈 별', { isReach: true }], ['경보', { hasAlert: true }]];

const text = (x: number, y: number, words: string, size = 12, color = '#e6ebf5', anchor = 'start') =>
  `<text x="${x}" y="${y}" font-size="${size}" fill="${color}" stroke="${MARK_EDGE}" stroke-width="3" paint-order="stroke" stroke-linejoin="round" text-anchor="${anchor}">${words}</text>`;
const boxed = (x: number, y: number, inside: string) => `<g transform="translate(${x - RING_BOX / 2} ${y - RING_BOX / 2})">${inside}</g>`;
const mark = (kind: Kind, x: number, y: number) => `<g transform="translate(${x - 10} ${y - 10})">${markSvg(kind)}</g>`;
const wave = (x: number, y: number, from: number, isStill = false) => (isStill
  ? `<circle cx="${x}" cy="${y}" r="${from + STILL_PX}" fill="none" stroke="${RINGS.own.color}" stroke-width="3"/>`
  : [0.15, 0.5, 0.8].map((t) => `<circle cx="${x}" cy="${y}" r="${from + 26 * t}" fill="none" stroke="${RINGS.own.color}" stroke-width="${3.4 - 2 * t}" opacity="${((1 - t) ** 1.2).toFixed(2)}"/>`).join(''));
const ringAt = (x: number, y: number, ring: Ring, look: RingLook = {}, kind: Kind | null = 'port') => [
  isOrderRing(ring) && !look.isFar ? `<circle cx="${x}" cy="${y}" r="${ringRadius(ring, look)}" fill="${RING_GROUND.color}" opacity="${RING_GROUND.opacity}"/>` : '',
  kind ? mark(kind, x, y) : '', boxed(x, y, strokesSvg(ringStrokes(ring, look))),
].join('');
/** A green place with one more ring outside: the ground lies under all of it. */
const doubled = (x: number, y: number, ring: Ring, look: RingLook = {}) => [
  isOrderRing(ring) ? `<circle cx="${x}" cy="${y}" r="${ringRadius(ring, { isOuter: true })}" fill="${RING_GROUND.color}" opacity="${RING_GROUND.opacity}"/>` : '',
  mark('port', x, y), boxed(x, y, strokesSvg(ringStrokes(ring, { ...look, isOuter: true }))), boxed(x, y, strokesSvg(ringStrokes('own'))),
].join('');
const disc = (x: number, y: number, count: number, isLive: boolean) => {
  const r = groupRadius(count);
  return `<circle cx="${x}" cy="${y}" r="${isLive ? r : r - RINGS.record.width / 2}" fill="${isLive ? GROUP_DISC.color : MARK_EDGE}" stroke="${isLive ? GROUP_DISC.edge : RINGS.record.color}" stroke-width="${isLive ? GROUP_DISC.edgeWidth : RINGS.record.width}"/>`
    + `<text x="${x}" y="${y + 4.2}" font-size="${GROUP_DISC.textSize}" text-anchor="middle" fill="${isLive ? GROUP_DISC.text : RINGS.record.color}">${count}</text>`;
};
const ships = (width: number, height: number) => Array.from({ length: 260 }, (_, i) => {
  const [x, y] = [(i * 73.7) % width, (i * 41.3 + (i % 7) * 11) % height];
  return `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${(i * 47) % 360}) scale(.42) translate(-10 -10)" opacity=".9">${markSvg('ship')}</g>`;
}).join('');

function rings(top: number): string {
  const rows = RING_IDS.map((ring, i) => {
    const y = top + 40 + i * 54;
    const cells = LOOKS.map(([, look], j) => ((look.isLikely || look.isReach) && !isOrderRing(ring) ? '' : ringAt(128 + j * 58, y, ring, look))).join('');
    const outer = ring === 'own' || ring === 'record' ? '' : doubled(128 + 4 * 58, y, ring, { isLikely: isOrderRing(ring) });
    const far = ring === 'own' ? disc(352 + 70, y, 1, true) : ring === 'record' ? disc(352 + 70, y, 1, false) : ringAt(352 + 70, y, ring, { isFar: true }, null);
    return `${text(14, y + 4, NAMES[ring])}${cells}${outer}${far}`;
  });
  const heads = [...LOOKS.map(([name], j) => text(128 + j * 58, top + 8, name, 11, '#aab4cc', 'middle')), text(128 + 4 * 58, top + 8, '초록 밖', 11, '#aab4cc', 'middle'), text(422, top + 8, '멀리서', 11, '#aab4cc', 'middle')];
  return heads.join('') + rows.join('');
}
function rest(top: number): string {
  const [live, both] = [ringEdge('own'), ringEdge('coming', { isOuter: true, isLikely: true })];
  return [
    wave(50, top + 40, live), ringAt(50, top + 40, 'own'), wave(140, top + 40, both), doubled(140, top + 40, 'coming', { isLikely: true }),
    wave(230, top + 40, both, true), doubled(230, top + 40, 'tender'), text(50, top + 88, '물결', 11, '#aab4cc', 'middle'), text(230, top + 88, '멈춘 고리', 11, '#aab4cc', 'middle'),
    ringAt(320, top + 40, 'coming', {}, 'power'), boxed(320, top + 40, strokesSvg(SIDE_MARKS['rival-seen'])), text(320, top + 88, 'B도 있음', 11, '#aab4cc', 'middle'),
    ringAt(410, top + 40, 'tender', {}, 'gas'), boxed(410, top + 40, strokesSvg(SIDE_MARKS.picked)), text(410, top + 88, '고른 곳', 11, '#aab4cc', 'middle'),
    wave(50, top + 140, groupRadius(3) + 1.5), disc(50, top + 140, 3, true), wave(130, top + 140, groupRadius(12) + 1.5), disc(130, top + 140, 12, true), disc(210, top + 140, 5, false),
    text(130, top + 184, '묶음: 지금 있음', 11, '#aab4cc', 'middle'), text(230, top + 184, '기록뿐', 11, '#aab4cc', 'middle'),
    ...KIND_IDS.filter((k) => KINDS[k].on === 'point').map((kind, i) => mark(kind, 290 + (i % 6) * 26, top + 124 + Math.floor(i / 6) * 26)),
  ].join('');
}
const HEIGHT = 580;
const panel = (width: number, ground: string, hasShips = false) => {
  const inner = `${ground}${hasShips ? ships(460, HEIGHT) : ''}${rings(20)}${rest(370)}`;
  return `<svg width="${width}" height="${(width * HEIGHT) / 460}" viewBox="0 0 460 ${HEIGHT}">${inner}</svg>`;
};
const dark = `<rect width="460" height="${HEIGHT}" fill="${GROUND.water}"/><path d="M0 0H460V170C340 210 250 120 120 190S20 330 0 340Z" fill="${GROUND.land}"/>`;
const photo = PHOTO.map((color, i) => `<rect x="${i * 153.4}" width="154" height="${HEIGHT}" fill="${color}"/>`).join('');
const page = (width: number, columns: number) => `<!DOCTYPE html><html lang="ko"><meta charset="utf-8"><title>고리 견본</title>
<style>body{margin:0;padding:16px;background:${MARK_EDGE};color:#e6ebf5;font:13px 'Noto Sans KR','Malgun Gothic',sans-serif}main{display:grid;grid-template-columns:repeat(${columns},${width}px);gap:16px}figure{margin:0}figcaption{margin:0 0 6px;color:#aab4cc}svg{display:block}</style>
<main>${[['어두운 지도', panel(width, dark)], ['배가 많은 바다', panel(width, dark, true)], ['사진: 사막, 구름, 바다', panel(width, photo)]].map(([title, svg]) => `<figure><figcaption>${title}</figcaption>${svg}</figure>`).join('')}</main></html>`;
mkdirSync(out, { recursive: true });
writeFileSync(join(out, 'specimen-1440.html'), page(459, 3));
writeFileSync(join(out, 'specimen-390.html'), page(358, 1));
console.log(`specimen: ${RING_IDS.length} rings, alert ${ALERT.color}, in ${out}`);
