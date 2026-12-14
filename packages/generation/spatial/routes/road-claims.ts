import type { DurableId } from "@scenurgy/contracts";
import type { Point } from "./mesh";

export type RoadBounds = readonly [x0: number, z0: number, x1: number, z1: number];

export interface RoadClaim {
  readonly id: DurableId;
  readonly bounds: RoadBounds;
  /** Longitudinal axis and start in half-mm ticks; positive denominator. */
  readonly axis: 0 | 2;
  readonly origin: bigint;
  readonly elevation: bigint;
  readonly rise: bigint;
  readonly run: bigint;
}

const ticks = (millimetres: number) => BigInt(millimetres * 2);
const aligned = (raw: number) => Number.isSafeInteger(raw * 2) && Math.abs(raw) <= 65536000;

export function linearClaim(id: DurableId, a: Point, b: Point, widthMm: number) {
  const axis = a[2] === b[2] && a[0] !== b[0] ? 0 : a[0] === b[0] && a[2] !== b[2] ? 2 : undefined;
  if (
    axis === undefined ||
    !Number.isSafeInteger(widthMm) ||
    widthMm <= 0 ||
    widthMm > 64000 ||
    ![...a, ...b].every(aligned)
  )
    return;
  const radius = widthMm / 2;
  const bounds: RoadBounds =
    axis === 0
      ? [Math.min(a[0], b[0]), a[2] - radius, Math.max(a[0], b[0]), a[2] + radius]
      : [a[0] - radius, Math.min(a[2], b[2]), a[0] + radius, Math.max(a[2], b[2])];
  const signedRun = b[axis] - a[axis];
  return {
    id,
    bounds,
    axis,
    origin: ticks(a[axis]),
    elevation: ticks(a[1]),
    run: ticks(Math.abs(signedRun)),
    rise: ticks((b[1] - a[1]) * Math.sign(signedRun)),
  } satisfies RoadClaim;
}

function numerator(c: RoadClaim, point: readonly [number, number]) {
  return c.elevation * c.run + (ticks(point[c.axis === 0 ? 0 : 1]) - c.origin) * c.rise;
}

/**
 * Prove independent lane claims do not intersect at grade before they can enter the
 * directed graph. Co-planar indexed faces are ignored by the separate headroom check,
 * since they are needed at lawful seams. An ordinary seam shares only an edge and
 * is excluded here. Over a positive-area intersection, corner differences bound
 * the affine height difference everywhere, including on an inclined deck.
 */
export function intersectingClaims(claims: readonly RoadClaim[]): DurableId | undefined {
  const ordered = [...claims].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  for (const [index, a] of ordered.entries()) {
    for (let other = index + 1; other < ordered.length; other++) {
      const b = ordered[other];
      if (!b) continue;
      const x0 = Math.max(a.bounds[0], b.bounds[0]),
        x1 = Math.min(a.bounds[2], b.bounds[2]);
      const z0 = Math.max(a.bounds[1], b.bounds[1]),
        z1 = Math.min(a.bounds[3], b.bounds[3]);
      if (x0 >= x1 || z0 >= z1) continue;
      let positive = false,
        negative = false;
      for (const point of [
        [x0, z0],
        [x0, z1],
        [x1, z0],
        [x1, z1],
      ] as const) {
        const d = numerator(a, point) * b.run - numerator(b, point) * a.run;
        if (d === 0n) return b.id;
        if (d > 0n) positive = true;
        else negative = true;
      }
      if (positive && negative) return b.id;
    }
  }
  return undefined;
}
