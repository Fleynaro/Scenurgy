import type { BoundedGraph } from "@scenurgy/contracts";
import { fraction } from "../plan/search";
import { embedCircuit, supportedNetwork } from "./circuit";
import type { CircuitFit, TrialProbe } from "./circulation";
import { bend, planTurns, selectedTurns, turningNetwork, turnLimit } from "./turn";

type Edge = BoundedGraph["edges"][number];
type Fit = NonNullable<ReturnType<typeof supportedNetwork>>;
type Eligible = (first: Edge, second: Edge) => boolean;

/** @param fit - Already checked connectivity and physical adjacency.
 * @param graph - Unchanged direction and ID of each link.
 * @param primary - A demonstrated apron cut. No other path from below
 * reaches this component. @param accepts - Optional horizontal socket
 * obligations. A straight solver must not invent a need for a spare leaf.
 * @returns Directed cuts strictly beyond the first arrival. Rejecting
 * vertices shared by both flights keeps each physical contact alias
 * one-to-one: there is no ambiguous landing in the middle of two stairs.
 * A low-link walk, rather than a repeated flood per candidate, visits
 * each incident link at most twice within the same bounded graph. */
function nested(fit: Fit, graph: BoundedGraph, primary: Edge, accepts?: Eligible) {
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
  return graph.edges.filter((e) => next.get(e.to) === e.from && (!accepts || accepts(primary, e)));
}

/** @param graph - The submitted passage graph; no nodes may be inserted.
 * @param fit - Admissible incidence and first cuts, not a solved placement.
 * @param seed - Only breaks ties between second flights.
 * @param probe - Existing shared domain and trial meter.
 * @param accepts - Optional independent socket obligations from the sweep.
 * @param landingColumn - Installed physical receiver, if the flight has an external mate.
 * @returns One joint assignment on the existing three-row envelope. Both
 * longitudinal bands are elongated, so the upper landing and all returns
 * agree even when the ascent feeds a network with no single-socket end.
 * The domain search owns a single 1,024-trial allowance across all cuts. */
function paired(
  graph: BoundedGraph,
  fit: Fit,
  seed: number,
  probe?: TrialProbe,
  accepts?: Eligible,
  landingColumn?: number,
) {
  const byAddress = (a: Edge, b: Edge) =>
    fraction(seed, "rise/upper/" + a.id) - fraction(seed, "rise/upper/" + b.id);
  return embedCircuit(graph, seed, 3, () => fit, {
    probe,
    ...(landingColumn !== undefined && { landingColumn }),
    nextFlights: (first) => nested(fit, graph, first, accepts).sort(byAddress),
  });
}

/** @param edge - Exact authored ascent whose arrival must serve a port.
 * @param column - Installed column on the free boundary of the station domain.
 * @returns A constrained embedding, not a sequence of restarts that could
 * spend a fresh budget for every candidate stair. */
export function arrivingAt(edge: string, column: number): CircuitFit {
  return (graph, seed, floors, probe) => {
    const fit = supportedNetwork(graph);
    if (floors !== 3 || !fit) throw RangeError("Expected three connected levels");
    return paired(graph, fit, seed, probe, (_, second) => second.id === edge, column);
  };
}

/** A larger parcel is offered only when three levels are requested.
 * No turn is implicit: no free horizontal terminal need exist. */
export const relayStations: CircuitFit = (graph, seed, floors, probe) => {
  const fit = supportedNetwork(graph);
  if (floors !== 3 || !fit) throw RangeError("Expected three connected levels");
  return paired(graph, fit, seed, probe);
};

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
    const plan = paired(
      graph,
      { ...fit, flights },
      seed,
      probe,
      (first, second) =>
        !pinned.includes(second) &&
        (pinned.length > 0 || fit.leaves.some((branch) => branch !== first && branch !== second)),
    );
    const branches = ids
      ? pinned
      : fit.leaves
          .filter((e) => e !== plan.primary && e !== plan.secondary)
          .sort((a, b) => fraction(seed, "arc/" + a.id) - fraction(seed, "arc/" + b.id))
          .slice(0, 1);
    return bend(plan, branches, seed, floors, probe);
  };
}
