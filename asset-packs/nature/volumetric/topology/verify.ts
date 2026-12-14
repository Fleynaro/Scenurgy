import { parseLocalId } from "@scenurgy/contracts";
import type { BoundedGraph, LocalId } from "@scenurgy/contracts";
import { readBoundaries } from "../boundary";
import { observed } from "../contract";
import type { SubtractiveVolume, VolumeOptions, VolumeSurface } from "../contract";
import { networkLimits, refused } from "./contract";
import type { ChamberNetworkQuery, ChamberNetworkResult, ChamberRoute } from "./contract";
import { traceProfile } from "./route";
import { surveySection, traceConnector } from "./section";

/** @param graph - Complete physically measured room/portal edges; parallel edges remain distinct.
 * @param start - Bound start role. @param blocked - Optional removed role; not merely a closed door.
 * @returns All remaining roles reachable via this finite graph. */
function reachable(graph: BoundedGraph, start: LocalId, blocked?: LocalId): Set<LocalId> {
  const queue = [start],
    visited = new Set(queue);
  for (let i = 0; i < queue.length; i++)
    for (const edge of graph.edges) {
      const at = queue[i],
        next = edge.from === at ? edge.to : edge.to === at ? edge.from : undefined;
      if (next !== undefined && next !== blocked && !visited.has(next)) {
        queue.push(next);
        visited.add(next);
      }
    }
  return visited;
}

/** Measure the realized graph, then test its independent cycle rank and a mandatory cut-through.
 * @param q - Scoped independent grant used to check the actual material and both final streams.
 * @param request - Room role envelopes, physical body and optional topology constraints.
 * @param candidate - Detached render/contact meshes; an authored adjacency list cannot replace them.
 * @param options - Bounded work, optional cancellation and operation-scoped telemetry.
 * @returns A connected physical room graph with explicit swept floor paths, or a classified refusal.
 * No World write, route execution, inference across unobserved neighbors or materializer-side promises. */
export function verifyChamberNetwork(
  q: SubtractiveVolume,
  request: ChamberNetworkQuery,
  candidate: Partial<VolumeSurface> | undefined,
  options: VolumeOptions<"nature.volume.verify_network"> = {},
): ChamberNetworkResult {
  return observed<ChamberNetworkResult, "nature.volume.verify_network">(
    options,
    "nature.volume.verify_network",
    () => {
      const actual = readBoundaries(q, candidate, options);
      if (actual.kind !== "Decoded") return actual;
      const section = surveySection(q, request, actual);
      if (section.kind !== "Section") return section;
      const { labels, chambers } = section,
        routes: ChamberRoute[] = [];
      const edges: { id: LocalId; from: LocalId; to: LocalId }[] = [];
      for (let at = 0; at < labels.length; at++) {
        if (labels[at] !== -1) continue;
        options.signal?.throwIfAborted();
        if (routes.length >= networkLimits.passages)
          return { kind: "BudgetExceeded", reason: "Budget" };
        const tag = -2 - routes.length,
          ends = traceConnector(at, tag, q.size[0], labels);
        if (!ends) return refused("Unknown", "UnresolvedPassage");
        const [a, b] = ends,
          from = chambers[a - 1],
          to = chambers[b - 1];
        if (!from || !to) throw new Error("Measured connector has no chamber owner");
        const floorPath = traceProfile(labels, q, request, tag, [
          [a, from],
          [b, to],
        ]);
        if (!floorPath) return refused("Unknown", "UnresolvedPassage");
        // The lowest occupied cell of a disjoint component is a unique scoped edge identity,
        // including parallel passages between the same pair; it never drives generation.
        const id = parseLocalId("passage." + String(at).padStart(4, "0"), "/network/edge");
        const edge = { id, from: from.id, to: to.id };
        edges.push(edge);
        routes.push({ ...edge, floorPath });
      }
      const first = chambers[0];
      if (!first) throw new Error("Surveyed section has no chamber");
      const graph: BoundedGraph = {
        kind: "graph",
        directed: false,
        nodes: chambers.map((r) => r.id),
        edges,
      };
      if (reachable(graph, first.id).size !== chambers.length)
        return refused("Rejected", "Disconnected");
      // Count the measured room/portal multigraph, never the arbitrary tessellation of a floor.
      const cycleRank = edges.length - chambers.length + 1;
      for (const relation of request.relations ?? []) {
        const { from, to } = relation;
        if (relation.kind === "through") {
          if (reachable(graph, from, relation.through).has(to))
            return refused("Rejected", "Bypass");
        } else {
          const count = edges.filter(
            (edge) =>
              (edge.from === from && edge.to === to) || (edge.from === to && edge.to === from),
          ).length;
          if (count < relation.min || count > relation.max)
            return refused("Rejected", "PassageCount");
        }
      }
      if (request.cycles && (cycleRank < request.cycles.min || cycleRank > request.cycles.max))
        return refused("Rejected", "CycleCount");
      return {
        kind: "Verified",
        frame: q.frame,
        sourcePin: q.sourcePin,
        boundaryFaces: actual.faces,
        graph,
        routes,
        cycleRank,
      };
    },
  );
}
