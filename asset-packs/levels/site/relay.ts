import type { BoundedGraph } from "@scenurgy/contracts";
import { fraction } from "../plan/search";
import { embedCircuit } from "./circuit";
import type { CircuitFit } from "./circulation";
import { bend, planTurns, selectedTurns, turningNetwork, turnLimit } from "./turn";

type Edge = BoundedGraph["edges"][number];
type Fit = NonNullable<ReturnType<typeof turningNetwork>>;

/** @param fit - Already checked connectivity and physical adjacency.
 * @param graph - Unchanged direction and ID of each link.
 * @param primary - A demonstrated apron cut. No other path from below
 * reaches this component. @param avoid - Directed horizontal sockets.
 * @returns Directed cuts strictly beyond the first arrival. Rejecting
 * vertices shared by both flights keeps each physical contact alias
 * one-to-one: there is no ambiguous landing in the middle of two stairs.
 * A low-link walk, rather than a repeated flood per candidate, visits
 * each incident link at most twice within the same bounded graph. */
function nested(fit: Fit, graph: BoundedGraph, primary: Edge, avoid: readonly Edge[]) {
  const seen = new Map<string, number>();
  const next = new Map<string, string>();
  const root = primary.to;
  function visit(v: string, parent: string): number {
    let low = seen.size;
    const start = low;
    seen.set(v, start);
    for (const w of fit.neighbours.get(v) ?? []) {
      if (w === parent) continue;
      const index = seen.get(w);
      if (index !== undefined) {
        low = Math.min(low, index);
        continue;
      }
      const child = visit(w, v);
      if (v !== root && child > start) next.set(w, v);
      low = Math.min(low, child);
    }
    return low;
  }
  visit(root, primary.from);
  // A physical cut above the entrance always points away from it:
  // every room is reachable by a directed path from that one source.
  return graph.edges.filter(
    (e) =>
      next.get(e.to) === e.from &&
      !avoid.includes(e) &&
      (avoid.length > 0 || fit.leaves.some((branch) => branch !== primary && branch !== e)),
  );
}

/** @param ids - Optional exact named turns. Preserve earlier selection
 * and trial order for one and two floors. A three-storey request can
 * spend 62 of the Site's 64 risers; a fourth cannot borrow capacity.
 * @returns A discrete fit, not a substitute for native seam verification. */
export function relayTurns(ids?: readonly string[]): CircuitFit {
  return (graph, seed, floors, probe) => {
    if (floors < 3) return (ids ? selectedTurns(ids) : planTurns)(graph, seed, floors, probe);
    const fit = turningNetwork(graph);
    const pinned = fit?.leaves.filter((e) => ids?.includes(e.id));
    if (
      floors !== 3 ||
      !fit ||
      !pinned ||
      (ids && (!ids.length || ids.length > turnLimit || pinned.length !== ids.length))
    )
      throw RangeError("Unsupported storeys or turn selection");
    const flights = fit.flights.filter((e) => !pinned.includes(e));
    const byAddress = (a: Edge, b: Edge) =>
      fraction(seed, "rise/upper/" + a.id) - fraction(seed, "rise/upper/" + b.id);
    const plan = embedCircuit(graph, seed, floors, () => ({ ...fit, flights }), {
      probe,
      nextFlights: (first) => nested(fit, graph, first, pinned).sort(byAddress),
    });
    const branches = ids
      ? pinned
      : fit.leaves
          .filter((e) => e !== plan.primary && e !== plan.secondary)
          .sort((a, b) => fraction(seed, "arc/" + a.id) - fraction(seed, "arc/" + b.id))
          .slice(0, 1);
    return bend(plan, branches, seed, floors, probe);
  };
}
