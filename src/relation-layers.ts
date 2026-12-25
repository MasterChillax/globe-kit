import { RINGS, RING_BOX, RING_GROUND, RING_IDS, RING_ZOOM, SIDE_MARKS, SIDE_MARK_IDS, isOrderRing, ringImageId, ringStrokes, sideMarkId, type RingLook, type RingStroke } from './relation';
import { GROUP_DISC, MARK_EDGE, groupRadius } from './look';
import { MARK_PIXEL_RATIO, groupImage, moreImage, strokesImage } from './mark-image';

/** MapLibre layers for relation.ts. The features of the source carry a PlaceLook; those of the groups a GroupLook. */

export interface PictureMap { hasImage(id: string): boolean; addImage(id: string, image: ImageData, options: { pixelRatio: number }): unknown }
/** A layer as MapLibre takes it. The kit has no MapLibre of its own to take the type from. */
export interface MapLayer { id: string; type: 'circle' | 'symbol'; source: string; minzoom?: number; maxzoom?: number; filter?: unknown[]; layout?: Record<string, unknown>; paint?: Record<string, unknown> }

/** Ten and more places are as large as it gets, and more than nine orders beside a disc are 「9+」. */
const LARGEST = 10;
const MOST_MORE = 9;
const discId = (count: number): string => `std-group-${Math.min(count, LARGEST)}`;
const moreId = (count: number, tone: string, hasLikely: boolean): string => `std-more-${count > MOST_MORE ? 'many' : count}-${tone.slice(1)}${hasLikely ? '-likely' : ''}`;

const SIZES: readonly RingLook[] = [{}, { isOuter: true }, { isFar: true }];
const LOOKS = [{}, { isLikely: true }, { isReach: true }, { hasAlert: true }, { hasAlert: true, isLikely: true }] as const satisfies readonly RingLook[];
/** All pictures of the rings and the discs. Called again it adds nothing. */
export function addRelationImages(map: PictureMap): void {
  const add = (id: string, image: () => ImageData): void => { if (!map.hasImage(id)) map.addImage(id, image(), { pixelRatio: MARK_PIXEL_RATIO }); };
  const box = (strokes: readonly RingStroke[]) => () => strokesImage(strokes, RING_BOX);
  // From afar a green place is a disc of groupLayers(), never a ring.
  for (const ring of RING_IDS) for (const size of SIZES) if (!(size.isFar && RINGS[ring].color === GROUP_DISC.color)) for (const look of LOOKS) add(ringImageId(ring, { ...size, ...look }), box(ringStrokes(ring, { ...size, ...look })));
  for (const mark of SIDE_MARK_IDS) add(sideMarkId(mark), box(SIDE_MARKS[mark]));
  for (let count = 1; count <= LARGEST; count += 1) add(discId(count), () => groupImage(count));
  const tones = [...new Set(RING_IDS.filter(isOrderRing).map((ring) => RINGS[ring].color))];
  for (const tone of tones) for (let count = 1; count <= MOST_MORE + 1; count += 1) for (const hasLikely of [false, true]) add(moreId(count, tone, hasLikely), () => moreImage(count > MOST_MORE ? `${MOST_MORE}+` : `+${count}`, tone, hasLikely));
}

const picture = (name: string): Record<string, unknown> => ({ 'icon-image': ['get', name], 'icon-allow-overlap': true, 'icon-ignore-placement': true });
/**
 * The rings of a source, in the order in which they lie: `ground`, then the marks of the app, then `rings`. The waves go under
 * `ground` (startPulse `under`). `far` is for a map that shows a continent or more.
 */
export function relationLayers(source: string, id = source): { ground: MapLayer; rings: MapLayer[]; far: MapLayer } {
  const layer = (name: 'ring' | 'outer' | 'far' | 'side', zooms: Pick<MapLayer, 'minzoom' | 'maxzoom'>): MapLayer => ({
    id: `${id}-${name}`, type: 'symbol', source, ...zooms, filter: ['!=', ['get', name], ''], layout: { ...picture(name), 'symbol-sort-key': ['get', 'over'] },
  });
  return {
    ground: {
      id: `${id}-ground`, type: 'circle', source, minzoom: RING_ZOOM, filter: ['>', ['get', 'ground'], 0],
      paint: { 'circle-color': RING_GROUND.color, 'circle-opacity': RING_GROUND.opacity, 'circle-radius': ['get', 'ground'] },
    },
    rings: [layer('outer', { minzoom: RING_ZOOM }), layer('ring', { minzoom: RING_ZOOM }), layer('side', { minzoom: RING_ZOOM })],
    far: layer('far', { maxzoom: RING_ZOOM }),
  };
}

/** Four corners round what the reader has picked, on top of everything. A white ring would look like an order to come. */
export const pickedLayer = (source: string, id = source): MapLayer => ({ id, type: 'symbol', source, layout: { 'icon-image': sideMarkId('picked'), 'icon-allow-overlap': true, 'icon-ignore-placement': true } });

/** The properties of a group for groupLayers(). */
export interface GroupLook { count: number; isLive: boolean; disc: string; more: string }
export const groupLook = ({ state, members, more }: { state: 'live' | 'record'; members: readonly unknown[]; more: { count: number; tone: string; hasLikely: boolean } | null }): GroupLook => ({
  count: members.length, isLive: state === 'live', disc: state === 'live' ? discId(members.length) : '', more: more ? moreId(more.count, more.tone, more.hasLikely) : '',
});
/** From the middle of a disc to that of the small number at its lower right. */
const MORE_AT = 13;
/**
 * From afar: discs with the number of places, full for what runs today and hollow for what is only on record. One place alone
 * is a 1. `font` must be one that the style of the map brings.
 */
export function groupLayers(source: string, { id = source, font = ['Noto Sans Regular'] }: { id?: string; font?: readonly string[] } = {}): MapLayer[] {
  const { width, color } = RINGS.record;
  const live: unknown[] = ['get', 'isLive'];
  return [
    {
      // Hollow, or what is only on record would look like what runs.
      id: `${id}-record`, type: 'circle', source, maxzoom: RING_ZOOM, filter: ['!', live],
      paint: {
        'circle-color': MARK_EDGE, 'circle-stroke-color': color, 'circle-stroke-width': width,
        'circle-radius': ['interpolate', ['linear'], ['get', 'count'], 1, groupRadius(1) - width, LARGEST, groupRadius(LARGEST) - width],
      },
    },
    {
      id: `${id}-disc`, type: 'symbol', source, maxzoom: RING_ZOOM,
      layout: {
        'icon-image': ['get', 'disc'], 'icon-allow-overlap': true, 'text-field': ['to-string', ['get', 'count']], 'text-font': [...font], 'text-size': GROUP_DISC.textSize,
        'text-allow-overlap': true, 'symbol-sort-key': ['get', 'count'],
      },
      paint: { 'text-color': ['case', live, GROUP_DISC.text, color] },
    },
    { id: `${id}-more`, type: 'symbol', source, maxzoom: RING_ZOOM, filter: ['!=', ['get', 'more'], ''], layout: { ...picture('more'), 'icon-anchor': 'left', 'icon-offset': [MORE_AT - 5, MORE_AT - 2] } },
  ];
}
