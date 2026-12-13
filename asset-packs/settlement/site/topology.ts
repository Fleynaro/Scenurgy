import { canonicalJson, parseLocalId, parseSymbol } from "@scenurgy/contracts";
import type { SiteItem } from "./model";

const array = (input: unknown): boolean => Array.isArray(input);
type Topology = NonNullable<SiteItem["topology"]>;
/** Serialized commitments stay far below the ordinary 64 KiB command cap,
 * including when a population would expand a single shape into many roles. */
export const topologyBytes = 6144;

/** @param value - Detached role input, potentially from another realm.
 * @returns Exact UTF-8 size of a canonical, closed graph or zero on refusal.
 * No caller may use array order to remap a socket on replay. The individual
 * provider, not this common boundary, decides which graphs are embeddable. */
export function topologySize(value: Topology): number {
  try {
    const { operation, graph } = value;
    const kind: unknown = graph.kind;
    if (
      parseSymbol(operation, "").length > 192 ||
      Object.keys(value).length !== 2 ||
      kind !== "graph" ||
      typeof graph.directed !== "boolean" ||
      Object.keys(graph).length !== 4 ||
      !array(graph.nodes) ||
      !array(graph.edges) ||
      !graph.nodes.length ||
      graph.nodes.length > 8 ||
      graph.edges.length > 8
    )
      return 0;
    let before = "";
    const nodes = new Set<string>();
    for (const id of graph.nodes) {
      if (parseLocalId(id, "") <= before) return 0;
      nodes.add(id);
      before = id;
    }
    before = "";
    for (const edge of graph.edges) {
      if (
        Object.keys(edge).length !== 3 ||
        parseLocalId(edge.id, "") <= before ||
        !nodes.has(edge.from) ||
        !nodes.has(edge.to) ||
        (!graph.directed && edge.to < edge.from)
      )
        return 0;
      before = edge.id;
    }
    // Symbol and local identifiers are ASCII, and the only other values
    // here are boolean and fixed wire keys, so code units equal bytes.
    const size = canonicalJson(value).length;
    return size <= 1536 ? size : 0;
  } catch {
    return 0;
  }
}

/** @param requested - Admitted graph. @param proposed - Worker or durable role.
 * @returns Exact graph equality, including stable edge identities. */
export function sameTopology(requested?: Topology, proposed?: Topology) {
  return requested === undefined
    ? proposed === undefined
    : proposed !== undefined &&
        topologySize(proposed) > 0 &&
        canonicalJson(requested) === canonicalJson(proposed);
}
