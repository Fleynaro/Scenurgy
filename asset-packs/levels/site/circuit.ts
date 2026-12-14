import type { BoundedGraph } from "@scenurgy/contracts";
import { fraction } from "../plan/search";
import { stationDomains } from "./domains";
import type { Arrangement, TrialProbe } from "./circulation";

/** @param graph - Normalized connectivity.
 * @returns The 1.4 reader admits exactly one independent cycle and a
 * branching entrance. Keep this narrow policy even when loading an
 * archive in a host with newer physical capabilities. */
export function circuit(graph: BoundedGraph) {
  return graph.edges.length === graph.nodes.length ? inspect(graph, 2) : undefined;
}

/** @param graph - Normalized connectivity with no cycle count hint.
 * @returns The same socket model for arbitrary connected non-tree inputs
 * inside the existing packet. The junction may follow an entrance vestibule
 * rather than requiring every approach to branch at its very first room. */
export function network(graph: BoundedGraph) {
  return inspect(graph, 1);
}

/** @param graph - Already normalized names and oriented endpoints.
 * @param minEntry - Number of sockets besides the incoming service aisle.
 * @param capacity - A larger declared station inventory may include a tree.
 * Omission is the original non-tree-only admission under the 8 + 8 packet.
 * @returns Undirected incidence, admissible street roots and possible
 * single flights. No positions, named scenarios or solver results. The
 * editor and the independent reader can use this structural check too. */
function inspect(graph: BoundedGraph, minEntry: number, capacity?: typeof stationCapacity) {
  const { nodes, edges } = graph;
  // The original small, branching trees retain their placement contract.
  // Everything else uses the same incidence constraints, even larger trees.
  // The packet, not a named layout or cycle rank, bounds the work.
  const valid = (id: string) => /^[A-Za-z][A-Za-z0-9_-]{0,19}$/u.test(id);
  if (
    !graph.directed ||
    nodes.length < (capacity ? 3 : 4) ||
    nodes.length > (capacity?.nodes ?? 8) ||
    edges.length < nodes.length - (capacity ? 1 : 0) ||
    edges.length > (capacity?.edges ?? 8) ||
    nodes.some((id) => !valid(id)) ||
    new Set(nodes).size !== nodes.length ||
    new Set(edges.map((e) => e.id)).size !== edges.length
  )
    return;
  const neighbours = new Map<string, string[]>(nodes.map((id) => [id, []]));
  for (const { id, from, to } of edges) {
    const a = neighbours.get(from),
      b = neighbours.get(to);
    if (!a || !b || from === to || a.includes(to) || !valid(id) || a.length >= 4 || b.length >= 4)
      return;
    a.push(to);
    b.push(from);
  }
  // An odd loop cannot close on a four-socket cardinal lattice: each
  // successful span toggles parity exactly once. Reject before fitting.
  const colour = new Map<string, boolean>();
  const start = nodes[0];
  if (!start) return;
  colour.set(start, false);
  for (const [id, c] of colour) {
    for (const other of neighbours.get(id) ?? []) {
      if (colour.get(other) === c) return;
      colour.set(other, !c);
    }
  }
  if (colour.size !== nodes.length) return;

  // Use every permissible root, not the first ID in lexical order. A unique
  // source fixes the entrance; a directed ring deliberately leaves it free.
  // One of the four wall sockets is already booked by the approach aisle.
  const roots = nodes.filter((id) => {
    const degree = neighbours.get(id)?.length;
    if (!degree || degree < minEntry || degree > 3) return false;
    const seen = new Set<string>([id]);
    for (const from of seen) for (const edge of edges) if (edge.from === from) seen.add(edge.to);
    return seen.size === nodes.length;
  });
  if (!roots.length) return;
  // A single rise must be a cut edge. Otherwise the other way around the
  // loop would have to meet that same landing one storey out of register.
  // Test undirected reachability since the physical openings are two-way.
  const flights = edges.filter((edge) => {
    if (!roots.includes(edge.from)) return false;
    const seen = new Set<string>([edge.from]);
    for (const id of seen)
      for (const other of neighbours.get(id) ?? []) {
        if (id === edge.from && other === edge.to) continue;
        seen.add(other);
      }
    return !seen.has(edge.to);
  });
  return { neighbours, roots, flights };
}

/** Stations in the same 5 × 3 parcel as the tree supplier. The streetward
 * row is z=0. A flat placement has an 8 m pitch in each direction. With a
 * flight the first longitudinal interval stretches to 14.7 m for all rooms.
 * Extending a whole interval, not one corridor, keeps loops metric. */
const stations = Array.from({ length: 15 }, (_, i) => [(i % 5) - 2, -Math.floor(i / 5)] as const);
const adjacent = stations.map(([x, z]) =>
  stations.flatMap(([u, v], j) => (Math.abs(x - u) + Math.abs(z - v) === 1 ? [j] : [])),
);

/** Even a graph occupying the whole footprint has at most one room per
 * station and one passage per undirected neighbour pair. The Site byte and
 * geometry limits also apply and can still rule out a dense candidate. */
export const stationCapacity = Object.freeze({
  nodes: stations.length,
  edges: adjacent.reduce((total, row) => total + row.length, 0) / 2,
});

/** @param graph - An authored component graph, not a placement guide.
 * @returns Structural admission for both trees and multi-loop networks. */
export function supportedNetwork(graph: BoundedGraph) {
  return inspect(graph, 1, stationCapacity);
}

/** @param graph - Admitted directed obligations, with no station hints.
 * @param seed - Addressed tie-break, not a layout selector.
 * @param floors - Number of elevations, one or two.
 * @param probe - Optional shared work account, including local exhaustion.
 * @param allowance - Optional smaller per-attempt station limit for a
 * constrained worker. It applies across every entrance, rise and rollback.
 * @returns A necessary discrete fit only. A planner can use this to
 * budget or reject a parcel before geometry. It cannot replace the native
 * portal solver, optical or physical transfer verification. */
export function planInteriorStations(
  graph: BoundedGraph,
  seed: number,
  floors: number,
  probe?: TrialProbe,
  allowance = 1024,
) {
  if ((floors !== 1 && floors !== 2) || !Number.isSafeInteger(seed))
    throw RangeError("Invalid station demand");
  return embedCircuit(graph, seed, floors, supportedNetwork, { probe, allowance });
}

/** @param graph - A simple connected graph admitted by this edition.
 * @param seed - Addressed candidate order. @param floors - Requested elevations.
 * @param admit - Installed structural policy, defaulting to the retained single circuit.
 * @param propagation - Optional larger search edition, with a caller-owned
 * debit hook and a local allowance that may only be lowered, never reset.
 * @returns A complete incidence-preserving assignment or a bounded refusal.
 * This only chooses stations; the existing Levels solver still has to fit
 * every portal, sweep, rise, chamber and each two-ended connection. */
export function embedCircuit(
  graph: BoundedGraph,
  seed: number,
  floors: number,
  admit = circuit,
  propagation?: {
    probe?: TrialProbe | undefined;
    allowance?: number;
    /** One optional receiver axis, in existing lateral stations. */
    landingColumn?: number;
    /** Optional compatible second-flight destinations, computed from incidence.
     * No secondary search may reset the same station account. */
    nextFlights?: (primary: BoundedGraph["edges"][number]) => BoundedGraph["edges"];
  },
): Arrangement {
  const geometry = admit(graph);
  if (!geometry) throw RangeError("Invalid circulation loop");
  const { neighbours, roots, flights } = geometry;
  const byAddress = (kind: string) => (a: string, b: string) =>
    fraction(seed, kind + a) - fraction(seed, kind + b);
  const selected = new Map<string, number>(),
    used = new Set<number>();
  // Charge attempted placements across *all* choices of root and rise.
  // No retry or orientation silently resets the allowance.
  let remaining = propagation?.allowance ?? 1024;
  if (!Number.isSafeInteger(remaining) || remaining < 0 || remaining > 1024)
    throw RangeError("Invalid station allowance");
  const probe = propagation?.probe;
  const refine = propagation && stationDomains(neighbours, adjacent, probe);
  function charge() {
    if (--remaining < 0) {
      probe?.("exhausted");
      throw RangeError("Circuit station allowance exhausted");
    }
    probe?.("trial");
  }
  type Edge = (typeof graph.edges)[number];
  let secondary: Edge | undefined;
  // A second rise occupies the second longitudinal interval on one
  // column. Its lower landing belongs exclusively to that flight, so
  // it cannot reuse the first flight's receiving fan. Propagate while
  // assigning cells rather than retrying a completed floor plan.
  function fit(follow?: readonly Edge[]): boolean {
    const viable = follow?.filter((e) => {
      const a = selected.get(e.from),
        b = selected.get(e.to);
      if (a === undefined && b === undefined) return true;
      const start = a ?? Number(b) - 5;
      return (
        start >= 5 &&
        start < 10 &&
        start !== 7 &&
        (propagation?.landingColumn === undefined ||
          stations[start]?.[0] === propagation.landingColumn) &&
        (a !== undefined || !used.has(start)) &&
        (b === undefined ? !used.has(start + 5) : b === start + 5)
      );
    });
    if (viable && !viable.length) return false;
    if (selected.size === graph.nodes.length) {
      secondary = viable?.[0];
      return true;
    }
    const supported = refine?.(selected);
    if (refine && !supported) return false;
    let next: string | undefined,
      domain: number[] = [];
    for (const [id, adj] of neighbours) {
      if (selected.has(id)) continue;
      const linked = adj.flatMap((n) => {
        const p = selected.get(n);
        return p === undefined ? [] : [p];
      });
      const first = linked[0];
      if (first === undefined) continue;
      // Intersect the domains of *every* established neighbour. Each
      // newly closed route is mandatory, including closures through a
      // previously shared passage or an already four-way junction. No
      // special choice of a spanning tree or last edge enters the search.
      const options = adjacent[first]?.filter(
        (p) =>
          !used.has(p) &&
          (!supported || supported(id, p)) &&
          linked.every((q) => adjacent[p]?.includes(q)) &&
          (adjacent[p]?.length ?? 0) >= adj.length,
      );
      if (!options?.length) return false;
      if (next === undefined || options.length < domain.length) {
        next = id;
        domain = options;
      }
    }
    if (next === undefined) return false;
    const key = "circuit/cell/" + next + "/";
    for (const p of domain.sort(
      (a, b) => fraction(seed, key + String(a)) - fraction(seed, key + String(b)),
    )) {
      charge();
      selected.set(next, p);
      used.add(p);
      if (fit(viable)) return true;
      selected.delete(next);
      used.delete(p);
    }
    return false;
  }
  for (const root of roots.sort(byAddress("circuit/entry/"))) {
    const choices =
      floors >= 2
        ? flights
            .filter((e) => e.from === root)
            .sort((a, b) => byAddress("circuit/rise/")(a.id, b.id))
        : [undefined];
    for (const primary of choices) {
      // The incoming aisle is on the centre column. A flight continues it
      // straight away from the street; the remaining sockets are free.
      if (propagation) charge();
      selected.clear();
      used.clear();
      selected.set(root, 2);
      used.add(2);
      if (primary) {
        selected.set(primary.to, 7);
        used.add(7);
      }
      const follow = floors === 3 && primary ? propagation?.nextFlights?.(primary) : undefined;
      if (floors === 3 && !follow) continue;
      if (!fit(follow)) continue;
      const cells = new Map<string, readonly [number, number]>();
      for (const [id, i] of selected) {
        const station = stations[i];
        if (!station) throw RangeError("Invalid station");
        cells.set(id, station);
      }
      // A pure loop has no leaf. A two-cut round chamber can take opposed
      // or orthogonal openings when both jamb chords have clearance.
      const drum = graph.nodes
        .filter((id) => id !== root && (neighbours.get(id)?.length ?? 5) <= 2)
        .sort(
          (a, b) =>
            (neighbours.get(a)?.length ?? 0) - (neighbours.get(b)?.length ?? 0) ||
            byAddress("circuit/rim/")(a, b),
        )[0];
      if (!drum) throw RangeError("No two-socket drum location");
      return {
        root,
        cells,
        order: graph.nodes,
        edges: graph.edges,
        primary,
        ...(secondary && { secondary }),
        drum,
        through: neighbours.get(drum)?.length === 2,
      };
    }
  }
  throw RangeError("Circuit cannot close within this parcel and storey demand");
}
