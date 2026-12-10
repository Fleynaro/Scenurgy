import { ContractFault, normalizeLengthTicks } from "@scenurgy/contracts";
import type { DurableId, LocalId, Vec2 } from "@scenurgy/contracts";
import type { OperationObservation } from "@scenurgy/telemetry";

/** An axis-aligned XZ rectangle in canonical metres within an enclosing frame. */
export interface PlanarBounds {
  /** Inclusive lower X and Z endpoints. */
  readonly min: Vec2;
  /** Upper X and Z endpoints. Boundaries may touch without consuming area twice. */
  readonly max: Vec2;
}

/** An independent exclusive allocation needed inside the enclosing rectangle. */
export interface AreaRequirement {
  /** Stable authoring ID within this layout. */
  readonly id: LocalId;
  /** Strictly positive safe integer square millimetres. */
  readonly minSquareMillimetres: number;
}

/** The resource being verified, on one plane of a declared right-handed frame. */
export interface ExclusiveLayoutScope {
  /** Frame in which all rectangle coordinates are compared. */
  readonly frame: DurableId;
  /** Exact usable area. A bounding box around concave available space is insufficient. */
  readonly usable: PlanarBounds;
  /** Complete mandatory exclusive allocations in this scope. */
  readonly requires: readonly AreaRequirement[];
}

/** A provisional allocation offered by a planner for independent checking. */
export interface AreaPlacement {
  /** The requirement receiving this rectangle. */
  readonly id: LocalId;
  /** The exclusive footprint in the witness's frame. */
  readonly bounds: PlanarBounds;
}

/** An offered layout may fail verification even when a different layout would work. */
export interface ExclusiveLayoutCandidate {
  /** Frame of the coordinates supplied by the planner. */
  readonly frame: DurableId;
  /** One allocation per requirement, supplied in any order. */
  readonly placements: readonly AreaPlacement[];
}

/** Options for bounded deterministic verification on the compute path. */
export interface ExclusiveLayoutOptions {
  /** Maximum declarations or placements, checked before allocating working memory. */
  readonly maxAllocations?: number;
  /** Maximum pair visits after the X sweep reaches potentially overlapping intervals. */
  readonly maxPairVisits?: number;
  /** @param name - Stable phase name. @returns Host-owned OpenTelemetry observation. */
  readonly observe?: (
    name: "generation.layout.verify_exclusive",
  ) => Pick<OperationObservation, "finish">;
}

/** The verification result concerns only an exclusive planar capacity resource. */
export type ExclusiveLayoutResult =
  | { readonly kind: "Witnessed"; readonly layout: ExclusiveLayoutCandidate }
  | {
      readonly kind: "Unsatisfiable";
      readonly reason: "AreaCapacity";
      /** Exact decimal numbers of square millimetres, suitable for serialized proof evidence. */
      readonly available: string;
      readonly required: string;
    }
  | {
      readonly kind: "InvalidScope";
      readonly reason: "InvalidBounds" | "DuplicateRequirement" | "InvalidMinimum";
    }
  | { readonly kind: "RejectedCandidate"; readonly reason: "FrameMismatch" | "MissingPlacement" }
  | {
      readonly kind: "RejectedCandidate";
      readonly reason: "UnexpectedPlacement" | "InvalidBounds" | "Outside" | "InsufficientArea";
      readonly id: LocalId;
    }
  | {
      readonly kind: "RejectedCandidate";
      readonly reason: "Overlap";
      readonly first: LocalId;
      readonly second: LocalId;
    }
  | { readonly kind: "BudgetExceeded"; readonly reason: "Allocations" | "PairVisits" };

/** Coordinates of a validated rectangle in signed millimetres on the named frame. */
interface Rectangle {
  readonly x0: number;
  readonly z0: number;
  readonly x1: number;
  readonly z1: number;
}

/** @param bounds - Authored metres. @returns Exact lattice endpoints, or undefined for an invalid rectangle. */
function rectangle(bounds: PlanarBounds): Rectangle | undefined {
  try {
    const x0 = normalizeLengthTicks(bounds.min[0], "m", "/min/0");
    const z0 = normalizeLengthTicks(bounds.min[1], "m", "/min/1");
    const x1 = normalizeLengthTicks(bounds.max[0], "m", "/max/0");
    const z1 = normalizeLengthTicks(bounds.max[1], "m", "/max/1");
    return x0 < x1 && z0 < z1 ? { x0, z0, x1, z1 } : undefined;
  } catch (error) {
    if (error instanceof ContractFault) return undefined;
    throw error;
  }
}

/**
 * Convert endpoints before subtraction. The span may exceed the binary64
 * safe-integer range even when both endpoints are individually safe.
 * @param box - Validated positive rectangle in lattice coordinates.
 * @returns Exact square millimetres.
 */
function area(box: Rectangle): bigint {
  return (BigInt(box.x1) - BigInt(box.x0)) * (BigInt(box.z1) - BigInt(box.z0));
}

/** @param inner - Offered exclusive rectangle. @param outer - Usable resource. @returns Whether every bound fits. */
function contains(inner: Rectangle, outer: Rectangle): boolean {
  return (
    inner.x0 >= outer.x0 && inner.z0 >= outer.z0 && inner.x1 <= outer.x1 && inner.z1 <= outer.z1
  );
}

/**
 * Independently check an offered constructive partition within its plane.
 * The sum bound proves infeasibility because all required pieces are exclusive
 * subsets of the same enclosing area. Every other failure describes only the
 * supplied arrangement. This phase cannot certify portals or vertical space.
 * @param scope - Usable resource and complete admitted minima.
 * @param candidate - Planner's concrete construction in the same frame.
 * @param options - Work limits and optional ancestor trace.
 * @returns Verified witness, area proof, or a classified failure.
 */
export function verifyExclusiveLayout(
  scope: ExclusiveLayoutScope,
  candidate: ExclusiveLayoutCandidate,
  options: ExclusiveLayoutOptions = {},
): ExclusiveLayoutResult {
  let span: Pick<OperationObservation, "finish"> | undefined;
  try {
    span = options.observe?.("generation.layout.verify_exclusive");
  } catch {
    /* Loss of diagnostics cannot invalidate a witness. */
  }
  let result: ExclusiveLayoutResult | undefined;
  let pairs = 0;
  try {
    result = inspectLayout(scope, candidate, options, () => ++pairs);
    return result;
  } finally {
    try {
      span?.finish(
        result === undefined ? "error" : "ok",
        result === undefined
          ? "InternalError"
          : result.kind === "Witnessed"
            ? "Witnessed"
            : result.reason,
        {
          "scenurgy.layout.allocations": candidate.placements.length,
          "scenurgy.layout.pair_visits": pairs,
        },
      );
    } catch {
      /* Keep the checked outcome even if export fails. */
    }
  }
}

/**
 * @param scope - Trusted request bounds and exact fixed-resource minima.
 * @param candidate - Proposed placements, checked independently of producer internals.
 * @param options - Per-verifier allocation and adjacency budgets.
 * @param visitPair - Advances the cumulative geometric pair count.
 * @returns Exact capacity proof, immutable witness, or a failure for this check.
 */
function inspectLayout(
  scope: ExclusiveLayoutScope,
  candidate: ExclusiveLayoutCandidate,
  options: ExclusiveLayoutOptions,
  visitPair: () => number,
): ExclusiveLayoutResult {
  const { maxAllocations = 1024, maxPairVisits = 8192 } = options;
  if (![maxAllocations, maxPairVisits].every((value) => Number.isSafeInteger(value) && value >= 0))
    throw new RangeError("Invalid layout verifier budget");
  if (scope.requires.length > maxAllocations || candidate.placements.length > maxAllocations)
    return { kind: "BudgetExceeded", reason: "Allocations" };
  const usable = rectangle(scope.usable);
  if (usable === undefined) return { kind: "InvalidScope", reason: "InvalidBounds" };
  const minimum = new Map<LocalId, bigint>();
  let required = 0n;
  for (const item of scope.requires) {
    if (minimum.has(item.id)) return { kind: "InvalidScope", reason: "DuplicateRequirement" };
    if (!Number.isSafeInteger(item.minSquareMillimetres) || item.minSquareMillimetres <= 0)
      return { kind: "InvalidScope", reason: "InvalidMinimum" };
    const value = BigInt(item.minSquareMillimetres);
    minimum.set(item.id, value);
    required += value;
  }
  const available = area(usable);
  if (available < required)
    return {
      kind: "Unsatisfiable",
      reason: "AreaCapacity",
      available: String(available),
      required: String(required),
    };

  // Frames may be compared only through an explicit transform. Rejection
  // leaves that conversion to the planner and does not imply infeasibility.
  if (candidate.frame !== scope.frame)
    return { kind: "RejectedCandidate", reason: "FrameMismatch" };
  const seen = new Set<LocalId>();
  const boxes: { readonly placement: AreaPlacement; readonly box: Rectangle }[] = [];
  for (const placement of candidate.placements) {
    const { id, bounds } = placement;
    const limit = minimum.get(id);
    if (limit === undefined || seen.has(id))
      return { kind: "RejectedCandidate", reason: "UnexpectedPlacement", id };
    seen.add(id);
    const box = rectangle(bounds);
    if (box === undefined) return { kind: "RejectedCandidate", reason: "InvalidBounds", id };
    if (!contains(box, usable)) return { kind: "RejectedCandidate", reason: "Outside", id };
    if (area(box) < limit) return { kind: "RejectedCandidate", reason: "InsufficientArea", id };
    boxes.push({ placement, box });
  }
  if (seen.size !== minimum.size) return { kind: "RejectedCandidate", reason: "MissingPlacement" };

  boxes.sort((a, b) => a.box.x0 - b.box.x0 || compareId(a.placement, b.placement));
  for (const [index, left] of boxes.entries()) {
    for (let rightIndex = index + 1; rightIndex < boxes.length; rightIndex++) {
      const right = boxes[rightIndex];
      // The sweep's remaining X minima only increase. A shared edge has
      // zero measure and is intentionally allowed by the capacity contract.
      if (right === undefined || left.box.x1 <= right.box.x0) break;
      if (visitPair() > maxPairVisits) return { kind: "BudgetExceeded", reason: "PairVisits" };
      if (left.box.z0 < right.box.z1 && right.box.z0 < left.box.z1)
        return {
          kind: "RejectedCandidate",
          reason: "Overlap",
          first: left.placement.id,
          second: right.placement.id,
        };
    }
  }

  // Preserve the original metre geometry in canonical role order. Copy all
  // coordinate tuples so a worker or caller cannot mutate retained evidence.
  const placements = boxes
    .map(({ placement }) => placement)
    .sort(compareId)
    .map(({ id, bounds: { min, max } }) =>
      Object.freeze({
        id,
        bounds: Object.freeze({
          min: Object.freeze([min[0] || 0, min[1] || 0] as const),
          max: Object.freeze([max[0] || 0, max[1] || 0] as const),
        }),
      }),
    );
  return Object.freeze({
    kind: "Witnessed",
    layout: Object.freeze({ frame: scope.frame, placements: Object.freeze(placements) }),
  });
}

/** @param a - First allocation. @param b - Second allocation. @returns Locale-independent ID order. */
function compareId(a: AreaPlacement, b: AreaPlacement): number {
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}
