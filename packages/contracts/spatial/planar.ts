import { ContractFault } from "../values/fault";
import type { Vec2 } from "./shape";
import { normalizeLengthTicks } from "../values/units";

/** Axis-aligned XZ bounds in canonical metres, with the frame declared by the caller. */
export interface PlanarBounds {
  /** Inclusive lower X and Z endpoints. */
  readonly min: Vec2;
  /** Upper X and Z endpoints. Shared edges have zero area. */
  readonly max: Vec2;
}

/** Exact lattice endpoints in signed millimetres; construct with `planarTicks`. */
export interface PlanarTicks {
  /** Lower X endpoint. */ readonly x0: number;
  /** Lower Z endpoint. */ readonly z0: number;
  /** Upper X endpoint. */ readonly x1: number;
  /** Upper Z endpoint. */ readonly z1: number;
}

/**
 * Convert a lattice-bound spatial contract without rounding its hard bounds.
 * @param bounds - Canonical metres on the millimetre lattice.
 * @param path - Source pointer used for any classified conversion failure.
 * @returns Exact positive extents in signed ticks.
 */
export function planarTicks(bounds: PlanarBounds, path: string): PlanarTicks {
  const x0 = normalizeLengthTicks(bounds.min[0], "m", path + "/min/0");
  const z0 = normalizeLengthTicks(bounds.min[1], "m", path + "/min/1");
  const x1 = normalizeLengthTicks(bounds.max[0], "m", path + "/max/0");
  const z1 = normalizeLengthTicks(bounds.max[1], "m", path + "/max/1");
  if (x0 >= x1 || z0 >= z1)
    throw new ContractFault("InvalidRequirement", path, "Planar bounds must have positive extent");
  return { x0, z0, x1, z1 };
}

/** @param inner - Offered bounds. @param outer - Same-frame capacity. @returns Inclusive containment. */
export function planarContains(inner: PlanarTicks, outer: PlanarTicks): boolean {
  return (
    inner.x0 >= outer.x0 && inner.z0 >= outer.z0 && inner.x1 <= outer.x1 && inner.z1 <= outer.z1
  );
}

/** @param a - First bounds. @param b - Second bounds in the same frame. @returns Positive-area intersection. */
export function planarOverlaps(a: PlanarTicks, b: PlanarTicks): boolean {
  return a.x0 < b.x1 && b.x0 < a.x1 && a.z0 < b.z1 && b.z0 < a.z1;
}
