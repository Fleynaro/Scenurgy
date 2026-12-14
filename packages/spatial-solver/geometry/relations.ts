import { ContractFault } from "@scenurgy/contracts";
import type { RequestShape, Vec2 } from "@scenurgy/contracts";
import type { SpatialWork } from "../search/budget";
import { commonArea, contained, planarDistance, type Planar } from "./planar";

/** If tagged, both operands must identify the very same frame. Omit only inside a co-framed job. */
interface Frame {
  readonly frame?: string;
}

/** Positive XYZ envelope or exact anchor in a right-handed frame with Y up. */
export type Solid = Extract<RequestShape, { kind: "point" | "volume" }> & Frame;
/** All coordinates inherit a single frame and scale for the duration of a query. */
export type Geometry = (Planar | Solid) & Frame;
/** Both operands and the comparison threshold must use the same coordinate basis. */
export interface Metric {
  readonly metric: "manhattan" | "euclidean";
  readonly unit: "cell" | "m";
}
/** A measured set separation. It describes the selected geometry, never inferred centres. */
export interface Separation extends Metric {
  readonly value: number;
}

/** @param point - Local point or volume. @returns Whether the target is three-dimensional. */
function spatial(point: Geometry): point is Solid {
  return (
    "kind" in point &&
    (point.kind === "volume" || (point.kind === "point" && point.position.length === 3))
  );
}

/** @param a - First shape. @param b - Second shape. Reject invalid dimensions and nonfinite coordinates.
 * Simple region admission and coordinate-frame identity remain the caller's responsibility. */
function check(a: Geometry, b: Geometry) {
  if (a.frame !== b.frame || a.frame === "")
    throw new ContractFault(
      "UnsupportedOperation",
      "/geometry",
      "Operands need a single common frame",
    );
  for (const shape of [a, b]) {
    if ("min" in shape) {
      const axes = spatial(shape) ? 3 : 2;
      if (shape.min.length !== axes || shape.max.length !== axes)
        throw RangeError("Invalid envelope dimension");
      for (let i = 0; i < shape.min.length; i++) {
        const lo = shape.min[i],
          hi = shape.max[i];
        if (
          lo === undefined ||
          hi === undefined ||
          !Number.isFinite(lo) ||
          !Number.isFinite(hi) ||
          lo >= hi
        )
          throw RangeError("Invalid positive envelope");
      }
    } else if (
      shape.kind === "point" &&
      (![2, 3].includes(shape.position.length) || !shape.position.every(Number.isFinite))
    )
      throw RangeError("Invalid anchor");
  }
  if (spatial(a) !== spatial(b))
    throw new ContractFault("UnsupportedOperation", "/geometry", "Explicit XZ projection required");
}

/** @param p - Point or envelope. @returns Closed bounds for each spatial axis. */
const extent = (p: Solid) => (p.kind === "point" ? { min: p.position, max: p.position } : p);
/** @param lo - First minimum. @param hi - First maximum. @param x - Second minimum.
 * @param y - Second maximum. @returns Nonnegative distance of two closed intervals. */
const gap = (lo: number, hi: number, x: number, y: number) => Math.max(0, lo - y, x - hi);

/**
 * @param a - First admitted closed set. @param b - Second set in the same frame.
 * @param basis - Explicit norm and length unit, no implicit conversion or projection.
 * @param work - Shared edge budget for path/region comparisons.
 * @returns Minimum distance. Positive-area overlap and boundary contact both give zero.
 */
export function distance(a: Geometry, b: Geometry, basis: Metric, work?: SpatialWork): Separation {
  check(a, b);
  const l1 = basis.metric === "manhattan";
  if (!["manhattan", "euclidean"].includes(basis.metric) || !["cell", "m"].includes(basis.unit))
    throw new ContractFault("UnsupportedOperation", "/distance", "Unsupported metric or unit");
  let value: number;
  if (spatial(a) && spatial(b)) {
    const left = extent(a),
      right = extent(b);
    const d = (i: 0 | 1 | 2) => gap(left.min[i], left.max[i], right.min[i], right.max[i]);
    value = l1 ? d(0) + d(1) + d(2) : Math.hypot(d(0), d(1), d(2));
  } else if (!spatial(a) && !spatial(b)) {
    if ("vertices" in a || "vertices" in b) value = planarDistance(a, b, l1, work);
    else {
      const left = "position" in a ? { min: a.position, max: a.position } : a;
      const right = "position" in b ? { min: b.position, max: b.position } : b;
      const dx = gap(left.min[0], left.max[0], right.min[0], right.max[0]);
      const dz = gap(left.min[1], left.max[1], right.min[1], right.max[1]);
      value = l1 ? dx + dz : Math.hypot(dx, dz);
    }
  } else
    throw new ContractFault("UnsupportedOperation", "/distance", "Mixed coordinate dimensions");
  if (!Number.isFinite(value))
    throw new ContractFault("UnsupportedOperation", "/distance", "Distance overflow");
  return { metric: basis.metric, unit: basis.unit, value };
}

/** @param value - Observed distance or limit. @param epsilon - Explicit roundoff in the same unit. */
function valid(value: number, epsilon: number) {
  if (!Number.isFinite(value) || value < 0 || !Number.isFinite(epsilon) || epsilon < 0)
    throw RangeError("Invalid separation or precision");
}

/** @param separation - Measured set distance. @param maximum - Inclusive upper bound in its unit.
 * @param roundoff - Explicit numerical comparison allowance. @returns Proximity to any part. */
export function near(separation: Separation, maximum: number, roundoff = 0) {
  valid(maximum, roundoff);
  valid(separation.value, 0);
  return separation.value - maximum <= roundoff;
}

/** @param separation - Measured set distance. @param minimum - Inclusive lower bound in its unit.
 * @param roundoff - Numerical comparison allowance. @returns Whether the gap reaches the bound.
 * Zero minimum imposes no separation; prohibit positive overlap separately if required. */
export function clearance(separation: Separation, minimum: number, roundoff = 0) {
  valid(minimum, roundoff);
  valid(separation.value, 0);
  return minimum - separation.value <= roundoff;
}

/** @param target - Entire point, path, polygon or envelope. @param container - Closed area or volume.
 * @param work - Optional cumulative budget for polygon operations.
 * @returns Whole-shape containment. Touching the boundary is allowed. */
export function inside(target: Geometry, container: Geometry, work?: SpatialWork): boolean {
  check(target, container);
  if (spatial(target) && spatial(container) && container.kind === "volume") {
    const box = extent(target);
    return ([0, 1, 2] as const).every(
      (i) => container.min[i] <= box.min[i] && box.max[i] <= container.max[i],
    );
  }
  if (!spatial(target) && !spatial(container)) {
    if ("min" in target && "min" in container)
      return (
        target.min[0] >= container.min[0] &&
        target.max[0] <= container.max[0] &&
        target.min[1] >= container.min[1] &&
        target.max[1] <= container.max[1]
      );
    return contained(target, container, work);
  }
  throw new ContractFault("UnsupportedOperation", "/inside", "Container must be an area or volume");
}

/** @param a - First bounded region or volume. @param b - Second in the same frame.
 * @param work - Optional cumulative budget for polygon operations.
 * @returns Strict area or volume overlap, excluding mere contact. */
export function overlaps(a: Geometry, b: Geometry, work?: SpatialWork): boolean {
  check(a, b);
  if (spatial(a) && spatial(b) && a.kind === "volume" && b.kind === "volume")
    return ([0, 1, 2] as const).every((i) => a.min[i] < b.max[i] && b.min[i] < a.max[i]);
  if (!spatial(a) && !spatial(b)) {
    if ("min" in a && "min" in b)
      return (
        a.min[0] < b.max[0] && b.min[0] < a.max[0] && a.min[1] < b.max[1] && b.min[1] < a.max[1]
      );
    return commonArea(a, b, work);
  }
  throw new ContractFault(
    "UnsupportedOperation",
    "/overlaps",
    "Positive areas or volumes required",
  );
}

/** @param a - Upper object. @param b - Lower object. @param minimum - Required vertical gap in metres.
 * @param roundoff - Explicit calculation error bound, metres. @returns Inclusive Y separation.
 * Horizontal overlap or support, if desired, needs its own measurement. */
export function above(a: Solid, b: Solid, minimum: number, roundoff = 0) {
  check(a, b);
  valid(minimum, roundoff);
  return extent(a).min[1] - extent(b).max[1] >= minimum - roundoff;
}

/** @param a - Lower object. @param b - Upper object. @param minimum - Minimum Y gap in metres.
 * @param roundoff - Explicit calculation error bound, metres. @returns Inverse of directed above. */
export function below(a: Solid, b: Solid, minimum: number, roundoff = 0) {
  return above(b, a, minimum, roundoff);
}

/** @param forward - Nonzero XZ front vector. @param toward - Nonzero direction to a target in the same frame.
 * @param radians - Maximum deviation in [0,π]. @returns Inclusive direction cone, independent of length. */
export function faces(forward: Vec2, toward: Vec2, radians: number) {
  const [x, z] = forward,
    [u, v] = toward;
  if (
    ![x, z, u, v, radians].every(Number.isFinite) ||
    radians < 0 ||
    radians > Math.PI ||
    (!x && !z) ||
    (!u && !v)
  )
    throw RangeError("Invalid facing vectors or tolerance");
  const a = Math.max(Math.abs(x), Math.abs(z)),
    b = Math.max(Math.abs(u), Math.abs(v));
  return (
    Math.atan2(
      Math.abs((x / a) * (v / b) - (z / a) * (u / b)),
      (x / a) * (u / b) + (z / a) * (v / b),
    ) <= radians
  );
}
