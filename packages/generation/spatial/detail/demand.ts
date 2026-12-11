import { parseDurableId } from "@scenurgy/contracts";
import type { DurableId } from "@scenurgy/contracts";
import { planSpecialists } from "../../specialists/specialist-graph";

/** One stable unit under a captured World/timeline, with the exact materialization recipe. */
export interface DetailRef {
  /** Unit identity, independent of surface-cell ownership and residency. */
  readonly id: DurableId;
  /** Canonical SHA-256 of the whole recipe, including pins, owner, frame and dependency references. */
  readonly recipe: string;
}

/** Host-verified metadata. Reading it is cheap and cannot create World entities or invoke builders. */
export interface DetailUnit extends DetailRef {
  /** Stable entity owning this detail. Several units may share it. */
  readonly owner: DurableId;
  /** Frame in which recipe and joins were verified. A child may use a different frame. */
  readonly frame: DurableId;
  /** Maximum bytes charged from admission until the actual output size is known. */
  readonly maxBytes: number;
  /** Explicit prerequisites; spatial descendants or siblings are never implicitly expanded. */
  readonly requires: readonly DetailRef[];
}

/** Host limits account for active leases, retired builds, traversal and all reserved output bytes. */
export interface DetailLimits {
  /** Concurrent active demand owners. */ readonly maxLeases: number;
  /** Maximum retained unit entries, including retiring builds. Also bounds each closure. */ readonly maxUnits: number;
  /** Maximum input roots plus dependency references inspected per acquisition. */ readonly maxReads: number;
  /** Maximum concurrent provider calls, including calls which ignored cancellation. */ readonly maxRunning: number;
  /** Aggregate bytes for queued/running reservations and measured resident resources. */ readonly maxBytes: number;
}

/** Demand never grants genesis or repairs a version mismatch. All rejection paths start zero new jobs. */
export interface DemandRefusal {
  readonly kind: "Refused";
  readonly reason:
    | "BudgetExceeded"
    | "MissingRecipe"
    | "IncompatibleRecipe"
    | "DependencyCycle"
    | "RetiredScope";
}

/**
 * Follow only prerequisite references reachable from the caller's selected roots.
 * The snapshot lookup belongs to one World/timeline and lock; a missing record can mean
 * unplanned detail and requires a distinct authorized generation request.
 * @param roots - Desired pinned units, including any explicit support or visibility demand.
 * @param lookup - Read-only exact scoped descriptor lookup, never an eager range scan.
 * @param limits - Bounds checked before bulk allocation or dependency inspection.
 * @returns Complete detached closure or a classified refusal, never a partial work order.
 */
export function planDetailDemand(
  roots: readonly DetailRef[],
  lookup: (id: DurableId) => DetailUnit | undefined,
  limits: DetailLimits,
): { readonly kind: "Planned"; readonly units: readonly DetailUnit[] } | DemandRefusal {
  if (roots.length > limits.maxReads) return { kind: "Refused", reason: "BudgetExceeded" };
  const pending = [...roots];
  const found = new Map<DurableId, DetailUnit>();
  let reads = roots.length;
  for (let i = 0; i < pending.length; i++) {
    const ref = pending[i];
    if (ref === undefined) throw new RangeError("Missing detail reference");
    parseDurableId(ref.id, "/demand/id");
    if (ref.recipe.length !== 64 || !/^[a-f0-9]{64}$/u.test(ref.recipe))
      throw new RangeError("Invalid detail recipe pin");
    const known = found.get(ref.id);
    if (known !== undefined) {
      if (known.recipe !== ref.recipe) return { kind: "Refused", reason: "IncompatibleRecipe" };
      continue;
    }
    if (found.size >= limits.maxUnits) return { kind: "Refused", reason: "BudgetExceeded" };
    const unit = lookup(ref.id);
    if (unit === undefined) return { kind: "Refused", reason: "MissingRecipe" };
    if (unit.id !== ref.id || unit.recipe !== ref.recipe)
      return { kind: "Refused", reason: "IncompatibleRecipe" };
    parseDurableId(unit.owner, "/demand/owner");
    parseDurableId(unit.frame, "/demand/frame");
    if (!Number.isSafeInteger(unit.maxBytes) || unit.maxBytes < 0)
      throw new RangeError("Invalid detail byte reservation");
    if (unit.requires.length > limits.maxReads - reads)
      return { kind: "Refused", reason: "BudgetExceeded" };
    reads += unit.requires.length;
    // Copy nested references as well as the descriptor: an asynchronous job must
    // not observe mutations of the host's returned arrays after acquisition.
    const requires = Object.freeze(
      unit.requires.map(({ id, recipe }) => Object.freeze({ id, recipe })),
    );
    found.set(
      unit.id,
      Object.freeze({
        id: unit.id,
        recipe: unit.recipe,
        frame: unit.frame,
        owner: unit.owner,
        maxBytes: unit.maxBytes,
        requires,
      }),
    );
    for (const dependency of requires) pending.push(dependency);
  }
  const units = [...found.values()];
  const graph = planSpecialists(
    units.map((unit) => ({ key: unit.id, reads: unit.requires.map((ref) => ref.id) })),
    {
      limits: { maxJobs: limits.maxUnits, maxReads: limits.maxReads, maxKeyUnits: 192 },
    },
  );
  // Compilation uses the existing SCC implementation. A mutually dependent
  // readiness group cannot be released by waiting on itself in a single worker.
  if (graph.kind !== "Planned") throw new Error("Invalid internally bounded detail graph");
  if (graph.groups.some((group) => group.cyclic))
    return { kind: "Refused", reason: "DependencyCycle" };
  return { kind: "Planned", units };
}
