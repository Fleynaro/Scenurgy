import { freezeData, scanSparseField } from "@scenurgy/contracts";
import type { SparseFieldGeometry, SymbolDefinition, Vec2 } from "@scenurgy/contracts";
import { known, unknown } from "./evaluate";
import type { OperationEvaluator, SemanticValue } from "./evaluate";

/** Registered boolean relation between an admitted shape and a dimensionless input field.
 * Used identically by hard constraints and ranked soft preferences; it never creates geometry
 * or claims that the World exhibits an authored density, slope, or vegetation distribution. */
export const spatialFieldAtLeast = freezeData({
  id: "spatial:fieldAtLeast",
  kind: "operation",
  label: "Minimum authored scalar field across the XZ footprint",
  signature: {
    args: [{ kind: "geometry" }, { kind: "field" }, { kind: "number", dimension: "dimensionless" }],
    result: { kind: "boolean" },
  },
} as const satisfies SymbolDefinition);

/** Bound one scan in an already bounded solver attempt. This adapter owns no World,
 * global field cache or branch-local subscriptions. */
export interface FieldAtLeastOptions {
  /** Maximum touched cells per invocation. Membership gaps stay unknown. */
  readonly maxCells?: number;
  /** Maximum number of actual scans admitted across all candidates in this operation instance. */
  readonly maxScans?: number;
  /** Attempt lifetime shared by preparation and cooperative evaluation. */
  readonly signal?: AbortSignal;
}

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

/** @param geometry - One operand from the scoped evaluator, not necessarily a geometry value.
 * @returns A verified 2-D measurement target, never a broad-phase approximation. */
function footprint(geometry: SemanticValue): SparseFieldGeometry | undefined {
  if (typeof geometry !== "object" || !("kind" in geometry)) return undefined;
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

/** @param value - Read-once trusted override; zero deliberately disables work.
 * @param fallback - Small normal attempt allowance. @param ceiling - Non-bypassable guard.
 * @returns A bounded safe integer. An invalid host configuration is not a geometric refutation. */
function budget(value: number | undefined, fallback: number, ceiling: number): number {
  const limit = value ?? fallback;
  if (!Number.isSafeInteger(limit) || limit < 0)
    throw new RangeError("Invalid field predicate budget");
  return Math.min(limit, ceiling);
}

/**
 * Create an operation for the captured logical session. A candidate can supply its actual
 * scoped geometry through a registered property; a raw shape literal is not a proof that
 * any particular building occupies it. Points use X,Z; positive-volume AABBs use their
 * exact projected rectangle, with the scanner's documented boundary convention. Paths
 * and nonrectangular regions must not be approximated by a bounding box or their vertices.
 * @param options - Finite horizontal work bound and optional cancellation signal.
 * @returns Three-valued evidence. Only a complete, unit-compatible scan can satisfy
 * (or falsify) this relation. Unset, unsupported and budget-limited reads never rank as true.
 */
export function fieldAtLeastOperation(options: FieldAtLeastOptions = {}): OperationEvaluator {
  // One closure per attempt (and a fresh closure for F11). Bounding a single footprint alone
  // would still allow a large candidate domain to run the same costly scan indefinitely.
  const maxCells = budget(options.maxCells, 1024, 4096);
  let remainingScans = budget(options.maxScans, 64, 256);
  const signal = options.signal;
  const limits = { maxCells, ...(signal ? { signal } : {}) };
  return (args) => {
    const [shape, field, threshold] = args;
    if (
      args.length !== 3 ||
      shape?.kind !== "known" ||
      field?.kind !== "known" ||
      threshold?.kind !== "known"
    )
      return unknown("FieldOperandsUnavailable");
    const geometry = shape.value;
    const source = field.value;
    const minimum = threshold.value;
    // A field's semantic domain is 'field', not field<dimension>. Its registered channel
    // and sample units were admitted, but this particular predicate must still agree with them.
    // The gateway turns even bare numeric shorthand for this operation into canonical unit 1.
    if (
      typeof source !== "object" ||
      !("kind" in source) ||
      source.kind !== "field" ||
      source.unit !== "1" ||
      typeof minimum !== "object" ||
      !("unit" in minimum) ||
      minimum.unit !== "1" ||
      !("value" in minimum) ||
      !Number.isFinite(minimum.value)
    )
      return unknown("FieldDimensionMismatch");
    const region = footprint(geometry);
    if (region === undefined) return unknown("UnsupportedFieldFootprint");
    if (signal?.aborted) return unknown("FieldScanCancelled");
    if (remainingScans === 0) return unknown("FieldScanBudget");
    // Charge unsuccessful reads too: a field with a single missing cell near the end is not free.
    remainingScans--;
    const scan = scanSparseField(source, region, limits);
    switch (scan.kind) {
      case "Complete":
        return known(scan.min >= minimum.value);
      case "Unknown":
        return unknown(scan.reason);
      case "BudgetExceeded":
        return unknown("FieldCellBudget");
      case "Cancelled":
        return unknown("FieldScanCancelled");
    }
  };
}
