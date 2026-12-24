/**
 * How far apart two colours look, for normal sight and three colour blindnesses, and how a colour stands on its ground.
 * An app checks its own chart colours with the same measure and the same limits as the map table.
 */
type Triple = [number, number, number];
const channel = (v: number): number => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
function linear(hex: string): Triple {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) throw new Error(`globe-kit: not a #rrggbb colour: ${hex}`);
  return [1, 3, 5].map((i) => channel(parseInt(hex.slice(i, i + 2), 16) / 255)) as Triple;
}
const times = (m: readonly Triple[], [r, g, b]: Triple): Triple => m.map((row) => row[0] * r + row[1] * g + row[2] * b) as Triple;

/** Machado, Oliveira and Fernandes 2009, full severity, on linear RGB. */
const BLINDNESS = {
  protan: [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
  deutan: [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.01182, 0.04294, 0.968881]],
  tritan: [[1.255528, -0.076749, -0.178779], [-0.078411, 0.930809, 0.147602], [0.004733, 0.691367, 0.3039]],
} as const satisfies Record<string, readonly Triple[]>;
export type Blindness = keyof typeof BLINDNESS;
export const BLINDNESSES = Object.keys(BLINDNESS) as Blindness[];

function oklab(hex: string, sight?: Blindness): Triple {
  const seen = sight ? (times(BLINDNESS[sight], linear(hex)).map((v) => Math.min(1, Math.max(0, v))) as Triple) : linear(hex);
  const [l, m, s] = times([[0.4122214708, 0.5363325363, 0.0514459929], [0.2119034982, 0.6806995451, 0.1073969566], [0.0883024619, 0.2817188376, 0.6299787005]], seen).map(Math.cbrt) as Triple;
  return times([[0.2104542553, 0.793617785, -0.0040720468], [1.9779984951, -2.428592205, 0.4505937099], [0.0259040371, 0.7827717662, -0.808675766]], [l, m, s]);
}

/** Distance in OKLab, times 100. */
export function colourDistance(a: string, b: string, sight?: Blindness): number {
  const [x, y] = [oklab(a, sight), oklab(b, sight)];
  return 100 * Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]);
}
/** WCAG contrast, 1 to 21. */
export function contrast(a: string, b: string): number {
  const [low, high] = [a, b].map((hex) => { const [r, g, b2] = linear(hex); return 0.2126 * r + 0.7152 * g + 0.0722 * b2; }).sort((p, q) => p - q) as [number, number];
  return (high + 0.05) / (low + 0.05);
}

/** For colours that only colour tells apart: marks of one shape, lines, the bars of one chart. */
export const COLOUR_LIMITS = { normal: 15, blind: 8 } as const;
export interface CloseColours { pair: [string, string]; normal: number; blind: number }
/** The pairs of a named set that lie closer than the limits; empty when the set is good. */
export function closeColours(colours: Readonly<Record<string, string>>, limits: { normal: number; blind: number } = COLOUR_LIMITS): CloseColours[] {
  const names = Object.keys(colours);
  return names.flatMap((a, i) => names.slice(i + 1).flatMap((b): CloseColours[] => {
    const normal = colourDistance(colours[a]!, colours[b]!);
    const blind = Math.min(...BLINDNESSES.map((sight) => colourDistance(colours[a]!, colours[b]!, sight)));
    return normal < limits.normal || blind < limits.blind ? [{ pair: [a, b], normal: +normal.toFixed(1), blind: +blind.toFixed(1) }] : [];
  }));
}
