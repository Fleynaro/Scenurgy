/**
 * Trusted specialist hooks. They own ordering, geometry and scratch, while the common
 * traversal owns quotas and branch lifetime. Each iterator step must itself be bounded.
 */
export interface PlacementSearch<Variable, Trial, Plan> {
  /** Number of resolved bindings. Zero still calls finish to check ambient constraints. */
  readonly count: number;
  /** Cumulative candidate visits, including unsuccessful trials and rolled-back subtrees. */
  readonly limit: number;
  /** Cancellation stops search and unwinds all installed branches before reaching the caller. */
  readonly signal?: AbortSignal;
  /** Optional earlier stop for a provider sharing a quota with terrain or route generation. */
  readonly depleted?: () => boolean;
  /** Select a yet-unbound variable under the current prefix. An empty domain can return undefined. */
  readonly select: (depth: number) => Variable | undefined;
  /** Enumerate in deterministic order. Yield undefined to charge a pre-rejected candidate. */
  readonly candidates: (variable: Variable) => Iterable<Trial | undefined>;
  /** Reject without writes or reserve a candidate and return its exact inverse. */
  readonly reserve: (variable: Variable, trial: Trial) => (() => void) | undefined;
  /** Check the whole arrangement and return detached evidence. Undefined retries the previous choice. */
  readonly finish: () => Plan | undefined;
}

/** Counters are cumulative. A proposal is still subject to independent publication checks. */
export type PlacementResult<Plan> = { readonly attempts: number; readonly backtracks: number } & (
  | { readonly kind: "Proposed"; readonly value: Plan }
  | { readonly kind: "Unknown"; readonly reason: "BudgetExceeded" | "SearchExhausted" }
);

/**
 * Depth-first search with dynamic ordering and reversible trial-local reservations.
 * @param search - One bounded specialist invocation, never a semantic request or a World.
 * @returns First detached proposal, or unknown. Exhausting a sampler cannot refute the goal.
 * Invalid host limits throw. Provider failures and cancellation propagate after cleanup.
 */
export function searchPlacements<Variable, Trial, Plan>(
  search: PlacementSearch<Variable, Trial, Plan>,
): PlacementResult<Plan> {
  const { count, limit, signal } = search;
  if (!Number.isSafeInteger(count) || count < 0 || !Number.isSafeInteger(limit) || limit < 0)
    throw RangeError("Invalid placement allowance");
  let attempts = 0,
    backtracks = 0;
  const exhausted = () => attempts >= limit || search.depleted?.() === true;
  signal?.throwIfAborted();
  // Limit native call-stack use even if a caller has accidentally supplied a huge role list.
  // A larger assignment can use a partitioning specialist, never a false negative here.
  if (count > 256 || count > limit)
    return { kind: "Unknown", reason: "BudgetExceeded", attempts, backtracks };
  const visit = (depth: number): Plan | undefined => {
    signal?.throwIfAborted();
    // A final admissible trial may use the last visit. Check the leaf before
    // refusing another sample, but never overdraw a host's shared allocation.
    if (search.depleted?.()) return;
    if (depth === count) return search.finish();
    if (attempts >= limit) return;
    const variable = search.select(depth);
    if (variable === undefined || exhausted()) return;
    for (const candidate of search.candidates(variable)) {
      if (search.depleted?.()) return;
      attempts++;
      signal?.throwIfAborted();
      const undo = candidate === undefined ? undefined : search.reserve(variable, candidate);
      if (undo) {
        // Unwind on every exit, including success and failure of the leaf checker.
        // A plan must be detached from all reservations by finish().
        try {
          const plan = visit(depth + 1);
          if (plan !== undefined) return plan;
        } finally {
          undo();
        }
        backtracks++;
      }
      // Check before advancing the iterator. A generator can do real work per yield.
      if (exhausted()) return;
    }
    return;
  };
  const value = visit(0);
  signal?.throwIfAborted();
  return value === undefined
    ? {
        kind: "Unknown",
        reason: exhausted() ? "BudgetExceeded" : "SearchExhausted",
        attempts,
        backtracks,
      }
    : { kind: "Proposed", value, attempts, backtracks };
}
