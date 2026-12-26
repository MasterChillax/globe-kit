import { describe, expect, test } from 'vitest';
import {
  ALERT, BADGE_IDS, buildPaint, closeColours, contrast, FAMILIES, FAMILY_IDS, ICON_IDS, ICONS, iconImageId, iconParts, iconSvg, MAIN_COLOR, ROUTES, routeSvg, STAGE_IDS, stepsSvg, type Route,
} from '../src/index';

const routes = Object.keys(ROUTES) as Route[];
const colours = Object.fromEntries(FAMILY_IDS.map((id) => [id, FAMILIES[id].color]));

describe('colours of the branches', () => {
  test('differ from each other, from the main colour and from an alert, as any two kinds do', () => {
    const { other: _, ...branches } = colours;
    expect(closeColours({ ...branches, own: MAIN_COLOR, alert: ALERT.color }, { normal: 12, blind: 6 })).toEqual([]);
  });
  test('stand out on dark land and water', () => {
    for (const id of FAMILY_IDS) for (const ground of ['#1a2438', '#0a101d']) expect(contrast(FAMILIES[id].color, ground), id).toBeGreaterThan(4.5);
  });
});

describe('pictures', () => {
  test('no two have the same drawing', () => {
    expect(new Set(ICON_IDS.map((id) => iconSvg(id, { color: '#ffffff' }))).size).toBe(ICON_IDS.length);
  });
  test('each stage and each badge changes the drawing of every picture', () => {
    for (const id of ICON_IDS) {
      const drawn = [...STAGE_IDS.map((stage) => iconSvg(id, { stage })), ...BADGE_IDS.map((badge) => iconSvg(id, { badge }))];
      expect(new Set(drawn).size, id).toBe(drawn.length);
    }
  });
  test('a full one is filled with its colour, a planned one only drawn round', () => {
    const { color } = FAMILIES[ICONS.wind.family];
    const filled = (stage: 'running' | 'building' | 'planned') => iconParts('wind', { stage }).filter(({ path, fill }) => path === ICONS.wind.body && fill === color).map(({ from }) => from);
    expect(filled('running')).toEqual([undefined]);
    expect(filled('building')).toEqual([7.8]);
    expect(filled('planned')).toEqual([]);
  });
  test('what is cut out of a full picture stays in sight in an empty one', () => {
    const { holes, family } = ICONS.substation;
    expect(iconParts('substation', { stage: 'planned' })).toContainEqual({ path: holes, fill: FAMILIES[family].color });
  });
  test('every drawing stays inside the box', () => {
    // Absolute moves and lines only; curves and arcs are looked at on the specimen.
    for (const id of ICON_IDS) for (const { path, shift } of iconParts(id)) {
      if (shift) continue;
      for (const [, x, y] of path.matchAll(/[ML](-?[\d.]+) (-?[\d.]+)/g)) expect(Math.min(+x!, +y!) >= 0 && Math.max(+x!, +y!) <= 20, `${id} ${x} ${y}`).toBe(true);
    }
  });
  test('a ring goes round the picture and keeps its stage and its badge', () => {
    const ringed = (stage: 'running' | 'building') => iconSvg('ship', { stage, badge: 'pause', ring: MAIN_COLOR });
    expect(ringed('running')).toContain(`stroke="${MAIN_COLOR}"`);
    expect(ringed('running')).not.toBe(ringed('building'));
    expect(ringed('running')).not.toBe(iconSvg('ship', { ring: MAIN_COLOR }));
  });
  test('two looks never share the name of an image, which no map style brings', () => {
    const names = ICON_IDS.flatMap((id) => [...STAGE_IDS.map((stage) => iconImageId(id, { stage })), ...BADGE_IDS.map((badge) => iconImageId(id, { badge })), iconImageId(id, { color: MAIN_COLOR }), iconImageId(id, { ring: MAIN_COLOR })]);
    expect(new Set(names).size).toBe(names.length);
    for (const name of names) expect(name).toMatch(/^std-icon\//);
  });
});

describe('lines', () => {
  test('differ in build and in colour', () => {
    expect(new Set(routes.map((id) => ROUTES[id].build)).size).toBe(routes.length);
    expect(new Set(routes.map((id) => ROUTES[id].color)).size).toBe(routes.length);
  });
  test('each stage and each rank has a sample of its own', () => {
    for (const id of routes) expect(new Set(STAGE_IDS.map((stage) => routeSvg(id, stage))).size, id).toBe(STAGE_IDS.length);
    expect(new Set(([undefined, 1, 2, 3, 4] as const).map((rank) => routeSvg('power-line', 'running', { rank }))).size).toBe(5);
  });
  test('ticks and beads are dashes of a second layer, a plain line needs none', () => {
    expect(buildPaint('power-line')?.paint).toHaveProperty('line-dasharray');
    // An arrow is no paint either: an app moves its own dots.
    expect(routes.filter((id) => buildPaint(id) === null)).toEqual(['gas-pipe', 'flow']);
  });
  test('a badge on a resting line is as grey as the line', () => {
    expect(routeSvg('gas-pipe', 'resting', { badge: 'pause' })).not.toContain('#ffffff');
    expect(routeSvg('gas-pipe', 'running', { badge: 'pause' })).toContain('#ffffff');
  });
});

test('a scale of five fills as many bars as it has reached', () => {
  const bars = ([0, 1, 2, 3, 4, 5] as const).map((step) => stepsSvg(step, '#ffffff').split('fill="#ffffff"').length - 1);
  expect(bars).toEqual([0, 1, 2, 3, 4, 5]);
});
