import type { SpatialWork } from "./budget";

/** Scratch interval for one scalar coordinate, inclusive in the caller's declared unit. */
export interface Interval {
  /** Smallest permitted coordinate. */ lo: number;
  /** Largest permitted coordinate. */ hi: number;
}

/** A directed difference bound: target >= source + step, in identical units. */
export interface Difference {
  readonly source: Interval;
  readonly target: Interval;
  readonly step: number;
}

/**
 * Bellman–Ford relaxation for a finite set of interval variables, in place. Increasing
 * lower bounds travel forward, decreasing upper bounds backward. Only contradictions
 * are decisive. A nonempty relaxation never certifies an actual placement.
 * @param edges - Ordered inequalities referring to trial-local intervals by identity.
 * @param epsilon - Conservative propagation roundoff, never an authorial relaxation.
 * @param work - Shared probe ceiling. On interruption discard all scratch intervals.
 * @returns False for disjoint endpoints or a positive cycle, true for convergence.
 */
export function propagateBounds(
  edges: readonly Difference[],
  epsilon: number,
  work: SpatialWork,
): boolean {
  if (!Number.isFinite(epsilon) || epsilon < 0) throw RangeError("Invalid coordinate precision");
  const variables = new Set<Interval>();
  // Count incident variables during the first charged pass. Isolated variables
  // cannot participate in a difference cycle and never need a propagation pass.
  for (let pass = 0; pass === 0 || pass < variables.size; pass++) {
    let changed = false;
    for (const { source, target, step } of edges) {
      work.spend(1);
      if (pass === 0) {
        if (![source.lo, source.hi, target.lo, target.hi, step].every(Number.isFinite))
          throw RangeError("Nonfinite coordinate bound");
        variables.add(source);
        variables.add(target);
      }
      if (source.lo + step > target.lo + epsilon) {
        target.lo = source.lo + step;
        changed = true;
      }
      if (target.hi - step < source.hi - epsilon) {
        source.hi = target.hi - step;
        changed = true;
      }
      if (source.lo > source.hi + epsilon || target.lo > target.hi + epsilon) return false;
    }
    // A simple path has at most |V|-1 edges. Tightening on pass |V| implies a positive cycle.
    if (!changed) return true;
  }
  return false;
}
