import { scanSparseField } from "@scenurgy/contracts";
import type {
  RequestShape,
  SparseField,
  SparseFieldGeometry,
  SparseFieldReadOptions,
  Vec2,
} from "@scenurgy/contracts";

/**
 * @param corners - A measured rectangle may begin at any corner and use either winding.
 * @returns Exact XZ bounds only if the region *is* that rectangle. Four edges and an AABB
 * alone accept a bow tie, a duplicate corner, or a slanted quadrilateral.
 */
function rectangle(corners: readonly Vec2[]) {
  if (corners.length !== 4) return undefined;
  const xs = corners.map((p) => p[0]),
    zs = corners.map((p) => p[1]);
  if (!xs.every(Number.isFinite) || !zs.every(Number.isFinite)) return undefined;
  const min = [Math.min(...xs), Math.min(...zs)] as const;
  const max = [Math.max(...xs), Math.max(...zs)] as const;
  if (!(min[0] < max[0] && min[1] < max[1])) return undefined;
  let visited = 0;
  for (const [i, [x, z]] of corners.entries()) {
    const end = corners[(i + 1) % 4];
    // Exactly one coordinate stays constant along every boundary edge.
    if (!end || (x === end[0]) === (z === end[1])) return undefined;
    if ((x !== min[0] && x !== max[0]) || (z !== min[1] && z !== max[1])) return undefined;
    visited |= 1 << ((x === max[0] ? 2 : 0) + (z === max[1] ? 1 : 0));
  }
  return visited === 15 ? { kind: "rectangle" as const, min, max } : undefined;
}

/** @param geometry - Admitted value in the measured field frame.
 * @returns A verified 2-D measurement target, never a broad-phase approximation. */
export function fieldFootprint(geometry: RequestShape): SparseFieldGeometry | undefined {
  switch (geometry.kind) {
    case "region":
      return rectangle(geometry.vertices);
    case "point":
      return geometry.position.every(Number.isFinite)
        ? { kind: "point", position: [geometry.position[0], geometry.position[2]] }
        : undefined;
    case "volume":
      return geometry.min.every(Number.isFinite) &&
        geometry.max.every(Number.isFinite) &&
        geometry.min[1] < geometry.max[1]
        ? {
            kind: "rectangle",
            min: [geometry.min[0], geometry.min[2]],
            max: [geometry.max[0], geometry.max[2]],
          }
        : undefined;
    default:
      return undefined;
  }
}

/**
 * @param field - Canonical ordered cell-constant observations, including their scalar unit.
 * @param footprint - XZ point or full positive-area footprint in the same frame, in metres.
 * @param options - Bounded scan quota and optional cancellation.
 * @returns Actual extrema and covered cell count, or explicit unknown, cancellation or exhaustion.
 * Uses the contract's exact decimal face ownership. Never substitute a surrounding AABB.
 */
export function coverage(
  field: SparseField,
  footprint: SparseFieldGeometry,
  options?: SparseFieldReadOptions,
) {
  const result = scanSparseField(field, footprint, options);
  return result.kind === "Complete"
    ? { ...result, unit: field.unit, channel: field.channel }
    : result;
}
