import { clipExactPlane, type HPoint, type Point } from "./mesh";

export type ExactPoint = readonly [bigint, bigint, bigint];
export type Triple<T> = readonly [T, T, T];
const buffer = new DataView(new ArrayBuffer(4));
/** Float32 subnormal unit. Every original Float32 value is an integral multiple. */
const metre = 1n << 149n;
const mmSquared = 1_000_000n;
const metreSquared = metre * metre;

/** @param value - Finite, already Float32 metres. @returns Its exact dyadic coordinate. */
function ticks(value: number) {
  buffer.setFloat32(0, value);
  const bits = buffer.getUint32(0);
  const mantissa = BigInt(bits & 0x7fffff);
  const exponent = (bits >>> 23) & 255;
  const count = exponent ? (mantissa | 0x800000n) << BigInt(exponent - 1) : mantissa;
  return bits >>> 31 ? -count : count;
}

/** @param p - Original indexed point, or a proposed Float32 cut.
 * @returns A point in the common exact dyadic metric. */
export const exact = ([x, y, z]: Point): ExactPoint => [ticks(x), ticks(y), ticks(z)];

/** @param p - Point. @param a - Origin. @returns Its exact translation. */
const diff = (p: ExactPoint, a: ExactPoint): ExactPoint => [p[0] - a[0], p[1] - a[1], p[2] - a[2]];
/** @param a - First vector. @param b - Second. @returns Cross product with original winding. */
const cross = (a: ExactPoint, b: ExactPoint): ExactPoint => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const dot = (a: ExactPoint, b: ExactPoint) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const horizontal = (a: ExactPoint, b: ExactPoint) => a[0] * b[0] + a[2] * b[2];

/** @param tri - Physical triangle. @returns Exact normal, not averaged across a station. */
export const normal = ([a, b, c]: Triple<ExactPoint>) => cross(diff(b, a), diff(c, a));

/** @param a - Segment endpoint vector. @param b - Other endpoint vector.
 * @param minimumMm - Hard minimum norm from the origin.
 * @returns True iff even the lowest *interior* norm on the XZ segment meets the minimum.
 * For the width test the vectors encode the two cuts' rail separation;
 * for radius they are from the pivot to one chord edge. No sampling. */
function segmentAtLeast(a: ExactPoint, b: ExactPoint, minimumMm: number) {
  const ab = diff(b, a),
    d = horizontal(ab, ab),
    crossTerm = horizontal(a, ab);
  const threshold = BigInt(minimumMm) ** 2n * metreSquared;
  if (!d || crossTerm >= 0n) return horizontal(a, a) * mmSquared >= threshold;
  if (-crossTerm >= d) return horizontal(b, b) * mmSquared >= threshold;
  // Minimum of |a+t(ab)|² at t=-dot(a,ab)/|ab|². Avoid dividing the exact fraction.
  return (horizontal(a, a) * d - crossTerm * crossTerm) * mmSquared >= threshold * d;
}

/** @param start - First left/right cut. @param end - Second.
 * @param widthMm - Minimum horizontal clear width between their interpolated rails. */
export const enoughWidth = (
  start: readonly [ExactPoint, ExactPoint],
  end: readonly [ExactPoint, ExactPoint],
  widthMm: number,
) => segmentAtLeast(diff(start[1], start[0]), diff(end[1], end[0]), widthMm);

/** @param a - Inner side's first vertex. @param b - Its second.
 * @param pivot - Packed XZ centre of turn, not a supplied fit from a mesh.
 * @param radiusMm - Minimum allowed actual radial distance on the inside chord. */
export const enoughRadius = (a: ExactPoint, b: ExactPoint, pivot: ExactPoint, radiusMm: number) =>
  segmentAtLeast(diff(a, pivot), diff(b, pivot), radiusMm);

/** @param a - First point of the cut. @param b - Last. @param c - Probe.
 * @returns Signed XZ side with the same orientation as the upward normal. */
export const sideOf = (a: ExactPoint, b: ExactPoint, c: ExactPoint) =>
  (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]);

/** @param axis - Actual upward floor normal. @param ceiling - Maximum slope ×1000.
 * @returns Exact predicate on the steepest directional gradient on this facet. */
export function withinGrade(axis: ExactPoint, ceiling: number) {
  return (
    axis[1] > 0n && horizontal(axis, axis) * mmSquared <= axis[1] ** 2n * BigInt(ceiling) ** 2n
  );
}

/** @param floor - One exact upward floor facet. @param obstacle - Real obstacle triangle.
 * @param headroomMm - Required vertical distance above the sloping facet.
 * @returns Whether a face intersects the open altitude band anywhere over the closed
 * horizontal footprint. Vertical side boundaries remain closed so a wall on the
 * internal diagonal or a shared station cannot fall between two cells. */
export function intrudesAbove(
  floor: Triple<ExactPoint>,
  obstacle: Triple<ExactPoint>,
  headroomMm: number,
) {
  const [start] = floor;
  const n = normal(floor);
  const bottom = (p: HPoint) =>
    dot(n, [p[0] - start[0] * p[3], p[1] - start[1] * p[3], p[2] - start[2] * p[3]]);
  const upper = (p: HPoint) => n[1] * BigInt(headroomMm) * metre * p[3] - 1000n * bottom(p);
  let polygon: HPoint[] = obstacle.map(([x, y, z]) => [x, y, z, 1n]);
  for (const [a, b] of [
    [floor[0], floor[1]],
    [floor[1], floor[2]],
    [floor[2], floor[0]],
  ] as const) {
    polygon = clipExactPlane(
      polygon,
      (p) => (b[2] - a[2]) * (p[0] - a[0] * p[3]) - (b[0] - a[0]) * (p[2] - a[2] * p[3]),
    );
    if (!polygon.length) return false;
  }
  polygon = clipExactPlane(clipExactPlane(polygon, bottom), upper);
  return polygon.some((p) => bottom(p) > 0n) && polygon.some((p) => upper(p) > 0n);
}
