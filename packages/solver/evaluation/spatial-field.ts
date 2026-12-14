import { coverage, fieldFootprint } from "@scenurgy/spatial-solver";
import { freezeData } from "@scenurgy/contracts";
import type { SymbolDefinition } from "@scenurgy/contracts";
import { known, unknown } from "./evaluate";
import type { OperationEvaluator } from "./evaluate";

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
    const region =
      typeof geometry === "object" && "kind" in geometry ? fieldFootprint(geometry) : undefined;
    if (region === undefined) return unknown("UnsupportedFieldFootprint");
    if (signal?.aborted) return unknown("FieldScanCancelled");
    if (remainingScans === 0) return unknown("FieldScanBudget");
    // Charge unsuccessful reads too: a field with a single missing cell near the end is not free.
    remainingScans--;
    const scan = coverage(source, region, limits);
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
