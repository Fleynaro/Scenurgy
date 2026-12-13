import { directions } from "../lattice";
import type { Cell, SitePlacement } from "../model";
import { roadClearance, roadSection } from "../road-profile";
import { kerbWidth } from "./street-profile";

/** Two directed, signed centre stations. Their order does not select the
 * stock, the pavement side, or the iteration order of the search. */
export type Promenade = readonly [Cell, Cell];

/** @param value - Untrusted request or topology anchors.
 * @returns A canonical metric frame or no supported continuous bearing.
 * Reserve the first and last connector hubs and two short return headings
 * on either side. Four pitches are therefore not part of the effective
 * diagonal run. Use the existing integral frontage-normal vocabulary
 * exactly; rounding to a nearby supported direction would tilt the door. */
export function promenadeFrame(value: unknown) {
  const valid = (n: unknown) =>
    typeof n === "number" && Number.isSafeInteger(n) && Math.abs(n) <= 2 ** 24;
  const at = (p: unknown): p is Cell =>
    Array.isArray(p) && p.length === 2 && valid(p[0]) && valid(p[1]);
  if (!Array.isArray(value) || value.length !== 2) return;
  const a: unknown = value[0],
    b: unknown = value[1];
  if (!at(a) || !at(b)) return;
  const axis = Math.abs(a[0] - b[0]) > Math.abs(a[1] - b[1]) ? (0 as const) : (1 as const);
  const cross = axis === 0 ? (1 as const) : (0 as const);
  const [from, to] = a[axis] < b[axis] ? [a, b] : [b, a];
  const first = from[axis],
    last = to[axis],
    start = from[cross],
    end = to[cross];
  const span = last - first - 4,
    drift = end - start;
  if (Math.abs(drift) < 6 || 4 * Math.abs(drift) > span || last - first > 128) return;
  const run = [8, 12, 16].find((d) => (d * drift) % span === 0);
  if (!run) return;
  return { axis, cross, first, last, start, end, run, rise: (run * drift) / span };
}
export type PromenadeFrame = NonNullable<ReturnType<typeof promenadeFrame>>;

/** @param a - First grant. @param b - Optional second grant.
 * @returns True only for identical anchors, including reversed input. */
export function samePromenade(a?: Promenade, b?: Promenade) {
  if (a === undefined || b === undefined) return a === b;
  const x = promenadeFrame(a),
    y = promenadeFrame(b);
  return !!(
    x &&
    y &&
    x.axis === y.axis &&
    x.first === y.first &&
    x.last === y.last &&
    x.start === y.start &&
    x.end === y.end
  );
}

/** @param pitch - Real survey metres. @param f - Exact admitted path.
 * @returns A reserved walking width at the narrowest possible cut. */
export function promenadeClear(pitch: number, f: PromenadeFrame) {
  const stretch = Math.hypot(f.rise, f.run) / f.run;
  return (
    pitch >= 6 &&
    pitch <= 10 &&
    pitch / 2 - (roadSection(pitch).pathHalf + kerbWidth) * stretch >= 2 * roadClearance
  );
}

/** One cut has an exact rational coordinate relative to the first anchor,
 * never an absolute floating-point metre address. For a turn, use the
 * larger of both adjacent transverse widths: neither strip loses clearance.
 * The central run is exactly perpendicular to the measured building front. */
function cut(f: PromenadeFrame, k: number) {
  const n = f.last - f.first - 1;
  const ticks = k <= 1 ? 0 : k >= n - 1 ? 2 * (n - 3) : 2 * k - 3;
  const distance = Math.min(k, n - k);
  const slope = distance === 0 ? 0 : distance === 1 ? f.rise / (2 * f.run) : f.rise / f.run;
  return { numerator: ticks * f.rise, scale: Math.hypot(1, slope) };
}

/** @param f - Measured axis. @param i - Signed station along that axis.
 * @returns Complete corridor ownership at this station. At a page cut
 * the two readers call exactly the same cut function with the same k.
 * Rounding is outward for the land reservation, never for the built lane. */
export function promenadeBand(f: PromenadeFrame, i: number) {
  const k = i - f.first - 1;
  if (k < 0 || i >= f.last) return;
  const a = cut(f, k),
    b = cut(f, k + 1);
  return {
    axis: f.axis,
    cross: f.cross,
    start: f.start,
    divisor: 2 * f.run,
    a,
    b,
    low: f.start + Math.floor(Math.min(a.numerator, b.numerator) / (2 * f.run)),
    high: f.start + Math.ceil(Math.max(a.numerator, b.numerator) / (2 * f.run)),
  };
}
export type PromenadeBand = NonNullable<ReturnType<typeof promenadeBand>>;

/** @param band - Independently reconstructed ownership.
 * @param c - Transverse station. @param pitch - Actual metres per station.
 * @returns Both physical cuts in station-local coordinates. Relative integer
 * subtraction precedes conversion even for a district a million cells away. */
export function promenadeCuts(band: PromenadeBand, c: number, pitch: number) {
  const half = roadSection(pitch).pathHalf;
  const local = ({ numerator, scale }: typeof band.a) => {
    const offset = (band.start - c) * band.divisor + numerator;
    return {
      centre: (offset * pitch) / band.divisor,
      half: half * scale,
      edge: (half + kerbWidth) * scale,
    };
  };
  return [local(band.a), local(band.b)] as const;
}

/** @param anchors - The specified, ordinary station path.
 * @param front - Street-side landing. @param item - Cardinal earthwork pad.
 * @param pitch - Survey spacing in metres.
 * @returns The unique allowed native face direction, not a suggested yaw.
 * The complete lot frontage belongs to the constant-heading interior. The
 * outermost station alone can expose its rim to a building. Preserve both
 * physical kerbs even at the tightest end of the landing station. */
export function promenadeNormal(
  anchors: Promenade,
  front: Cell,
  item: SitePlacement,
  pitch: number,
): Cell | undefined {
  const f = promenadeFrame(anchors);
  if (!f || item.pin || item.facing !== undefined) return;
  const i = front[f.axis],
    c = front[f.cross];
  const reach = (item.width - 1) / 2;
  if (i - reach < f.first + 3 || i + reach > f.last - 3) return;
  const direction = directions[item.turn]?.[f.cross];
  const band = promenadeBand(f, i);
  if (!direction || !band || c !== (direction > 0 ? band.low : band.high)) return;
  const h = roadSection(pitch).pathHalf;
  if (promenadeCuts(band, c, pitch).some((v) => direction * v.centre - v.edge <= -h + 0.01)) return;
  return f.axis === 0
    ? [-direction * f.rise, direction * f.run]
    : [direction * f.run, -direction * f.rise];
}
