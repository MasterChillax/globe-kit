import { ICON_MARGIN, iconParts, type Icon, type IconLook } from './icons';
import type { RingStroke } from './relation';
import { ALERT, GROUP_DISC, KINDS, MARK_BOX, MARK_CORE, MARK_EDGE, groupRadius, markPaint, type Kind, type Stage } from './look';

/** Pictures for map.addImage(id, image, { pixelRatio: MARK_PIXEL_RATIO }), the same as markSvg() draws. For the browser. */
export const MARK_PIXEL_RATIO = 2;

function drawn(size: number, draw: (pen: OffscreenCanvasRenderingContext2D) => void): ImageData {
  const side = Math.ceil(size * MARK_PIXEL_RATIO);
  // Every picture is read back at once. Without the hint the browser may draw it on the graphics card and wait for each one.
  const pen = new OffscreenCanvas(side, side).getContext('2d', { willReadFrequently: true });
  if (!pen) throw new Error('globe-kit: this browser cannot draw a mark');
  pen.scale(MARK_PIXEL_RATIO, MARK_PIXEL_RATIO);
  draw(pen);
  return pen.getImageData(0, 0, side, side);
}

export function markImage(kind: Kind, stage: Stage = 'running', tint?: string): ImageData {
  if (KINDS[kind].on === 'line') throw new Error(`globe-kit: ${kind} is a line, not a mark`);
  const { fill, stroke, width, hasCore } = markPaint(kind, stage, tint);
  return drawn(MARK_BOX, (pen) => {
    const shape = new Path2D(KINDS[kind].path);
    pen.lineJoin = 'round';
    pen.lineWidth = width + 2;
    pen.strokeStyle = MARK_EDGE;
    pen.stroke(shape);
    pen.lineWidth = width;
    pen.fillStyle = fill;
    pen.strokeStyle = stroke;
    pen.fill(shape);
    pen.stroke(shape);
    if (!hasCore) return;
    pen.fillStyle = stroke;
    pen.beginPath();
    pen.arc(MARK_BOX / 2, MARK_BOX / 2, MARK_CORE, 0, 2 * Math.PI);
    pen.fill();
  });
}

/** A picture of icons.ts, the same as iconSvg() draws, with its margin round the box of 20. */
export function iconImage(icon: Icon, look: IconLook = {}): ImageData {
  return drawn(MARK_BOX + 2 * ICON_MARGIN, (pen) => {
    pen.translate(ICON_MARGIN, ICON_MARGIN);
    pen.lineJoin = 'round';
    pen.lineCap = 'round';
    for (const { path, fill, stroke, width = 0, from, shift } of iconParts(icon, look)) {
      const shape = new Path2D(path);
      pen.save();
      if (from !== undefined) { pen.beginPath(); pen.rect(0, from, MARK_BOX, MARK_BOX - from); pen.clip(); }
      if (shift) { pen.translate(shift[0], shift[1]); pen.scale(shift[2], shift[2]); }
      if (fill) { pen.fillStyle = fill; pen.fill(shape); }
      if (stroke) { pen.lineWidth = width; pen.strokeStyle = stroke; pen.stroke(shape); }
      pen.restore();
    }
  });
}

/** The mark of an alert, as alertSvg() draws it. */
export function alertImage(): ImageData {
  return drawn(MARK_BOX, (pen) => {
    pen.beginPath();
    pen.arc(10, 10, 7.2, 0, 2 * Math.PI);
    pen.fillStyle = ALERT.color;
    pen.fill();
    pen.lineWidth = 2;
    pen.strokeStyle = ALERT.edge;
    pen.stroke();
    pen.lineWidth = 2.2;
    pen.lineCap = 'round';
    pen.strokeStyle = ALERT.ink;
    for (const [from, to] of [[5.6, 10.6], [13.6, 13.7]] as const) {
      pen.beginPath();
      pen.moveTo(10, from);
      pen.lineTo(10, to);
      pen.stroke();
    }
  });
}

/** Strokes of relation.ts in a square box. */
export function strokesImage(strokes: readonly RingStroke[], box: number): ImageData {
  return drawn(box, (pen) => {
    pen.lineJoin = 'round';
    for (const { path, color, width, isFilled, isRound, opacity } of strokes) {
      const shape = new Path2D(path);
      pen.fillStyle = pen.strokeStyle = color;
      pen.lineWidth = width;
      pen.lineCap = isRound ? 'round' : 'butt';
      pen.globalAlpha = opacity;
      if (isFilled) pen.fill(shape);
      if (width > 0) pen.stroke(shape);
    }
  });
}

/** How many orders lie under a disc, such as 「+2」, with a star before it where one of them is likely. */
export function moreImage(text: string, color: string, hasLikely: boolean): ImageData {
  return drawn(MORE_BOX, (pen) => {
    pen.font = '700 11px sans-serif';
    pen.textBaseline = 'middle';
    pen.lineJoin = 'round';
    pen.strokeStyle = MARK_EDGE;
    pen.fillStyle = color;
    const middle = MORE_BOX / 2;
    const star = new Path2D(smallStar(6, middle));
    pen.lineWidth = 2.4;
    if (hasLikely) pen.stroke(star);
    pen.lineWidth = 3.2;
    pen.strokeText(text, hasLikely ? 12 : 2, middle + 0.5);
    if (hasLikely) pen.fill(star);
    pen.fillText(text, hasLikely ? 12 : 2, middle + 0.5);
  });
}
const MORE_BOX = 30;
const smallStar = (x: number, y: number): string => `M${Array.from({ length: 10 }, (_, i) => {
  const [angle, radius] = [(i * Math.PI) / 5, i % 2 === 0 ? 4.6 : 1.9];
  return `${(x + radius * Math.sin(angle)).toFixed(2)} ${(y - radius * Math.cos(angle)).toFixed(2)}`;
}).join('L')}Z`;

/** The disc of several places. Its number is text of the map's own, GROUP_DISC.text at GROUP_DISC.textSize. */
export function groupImage(count: number, color: string = GROUP_DISC.color): ImageData {
  const radius = groupRadius(count);
  const middle = Math.ceil(radius + GROUP_DISC.edgeWidth);
  return drawn(2 * middle, (pen) => {
    pen.beginPath();
    pen.arc(middle, middle, radius, 0, 2 * Math.PI);
    pen.fillStyle = color;
    pen.fill();
    pen.lineWidth = GROUP_DISC.edgeWidth;
    pen.strokeStyle = GROUP_DISC.edge;
    pen.stroke();
  });
}
