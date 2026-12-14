# Bounded spatial search

[Spatial solver](../README.md) · [Public entry](../index.ts) · [Regression tests](../../../tests/property/spatial-solver.test.ts) · [Specialist feedback](../../../docs/GOAL_DRIVEN_GENERATION_PLAN.md)

A [work account](budget.ts) charges nonnegative integer probes across one attempt. Share it across preparatory work, all alternatives, rejected leaves and route reconstruction. Spending beyond the ceiling throws that account's unique exhaustion fault before changing the count. Cancellation propagates the signal's reason. Hosts may supply their own `SpatialWork` to connect to a larger budget.

## Search ownership

[Placement traversal](placements.ts) accepts the number of resolved bindings and a finite visit limit. The caller selects the next unresolved variable, yields trial poses in deterministic order, tests them and returns an inverse operation for each successful reservation. Undefined yields also consume an attempt. A reservation returning undefined must have made no writes. A complete prefix runs a final check. An undefined result resumes the previous iterator. The final check must copy any evidence that depends on mutable scratch because every accepted reservation unwinds in reverse order, including on success or exceptions.

The [floor planner](../../../asset-packs/interior/layout/placement.ts) places roots before their directed users and reserves independent access strips. The [survey planner](../../../asset-packs/settlement/site/solve.ts) chooses its most constrained remaining role at each step and checks routing and terrain at the leaf. Their constraint sets, sampling and independent verification stay local. Both consume the same traversal. It does no rule expansion, sibling authorization, randomization or publication.

The traversal stores one iterator and undo operation per bound variable, up to 256 active levels to bound the native stack. A higher count or exhausted visit limit returns `Unknown/BudgetExceeded`. Exhausting a sampled domain returns `Unknown/SearchExhausted`. These are distinct from a proven contradiction. Each trusted iterator step, selector and final check must itself have bounded work and memory. A host can stop the search earlier through its monotonically depleted shared quota. Returned counts are suitable for the surrounding provider's telemetry span.

## Necessary bounds and routes

[Difference propagation](propagation.ts) tightens trial-local intervals using inequalities of the form `target >= source + step`. Both endpoints and the signed step share one coordinate unit. Forward lower and reverse upper passes detect empty domains or positive cycles in at most V passes for V incident variables. Complexity is O(VE) time and O(V) auxiliary storage for E edges. A successful relaxation is only a necessary condition. Discard scratch after interruption. The caller supplies a conservative numeric roundoff for projection sums, then measures the final pose independently.

[Cardinal routing](path.ts) uses an indexed Dijkstra heap, one slot per reached address and ascending address as a stable tie-breaker. Supply a complete finite grid, valid starts, a target test and an edge enumerator with positive finite costs. The enumerator certifies every intermediate cell of longer straight edges. Vertical and horizontal runs are expanded only for the chosen route. The solver charges visited nodes and additional emitted cells. Both the window and expanded result are limited to 65,535 cells to contain memory even for long zigzags. Time is O((V+E) log V + L) for V cells, E emitted edges and L output addresses, excluding the caller's bounded checks. Storage is O(V+L). Absence of a path applies only to the supplied graph. Rules for lake banks, bridge supports, elevations and pedestrian movement remain with their specialists.

Run `npm exec vitest run tests/property/spatial-solver.test.ts` for rollback, exact work ceilings, directed routes, reversed neighbour order, graph distance controls and an exhaustive flood-fill comparison.
