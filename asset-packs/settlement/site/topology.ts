import { canonicalJson, defaultInputLimits, parseLocalId, parseSymbol } from "@scenurgy/contracts";
import type { SiteStockRecipe } from "../builders/site/stock";
import type { SiteItem } from "./model";

const array = (input: unknown): boolean => Array.isArray(input);
type Topology = NonNullable<SiteItem["topology"]>;
/** Serialized commitments stay far below the ordinary 64 KiB command cap,
 * including when a population would expand a single shape into many roles. */
export const topologyBytes = 6144;
// Guard the two axes separately before building any endpoint index. The
// common cap is only a parsing envelope; no provider is opted in by default.
const nodeCap = 16,
  edgeCap = 24;
// The writer stops before it appends an over-budget fragment. Do not
// allocate the whole candidate packet and only then compare its length.
const packet = { ...defaultInputLimits, maxBytes: 1536, maxArrayItems: edgeCap };
type GraphOffer = Pick<SiteStockRecipe, "graphOperation" | "graphNodeLimit" | "graphEdgeLimit">;

/** @param row - One immutable catalog recipe, not worker data.
 * @returns Whether its optional capacity is a complete bounded declaration. */
export function validGraphLimits(row: GraphOffer) {
  const { graphNodeLimit: nodes, graphEdgeLimit: edges } = row;
  if (nodes === undefined && edges === undefined) return true;
  return (
    row.graphOperation !== undefined &&
    nodes !== undefined &&
    edges !== undefined &&
    Number.isSafeInteger(nodes) &&
    nodes >= 1 &&
    nodes <= nodeCap &&
    Number.isSafeInteger(edges) &&
    edges >= 0 &&
    edges <= edgeCap
  );
}

/** @param row - A single stock recipe. Never combine the larger node
 * budget of one implementation and the edge budget of a different one.
 * @param value - Normalized commitment or absence on an ordinary item.
 * @returns Whether these counts and this operation belong to the same offer.
 * Versions without explicit limits retain exactly their original 8 + 8. */
export function acceptsGraph(row: GraphOffer | undefined, value?: Topology) {
  return (
    row?.graphOperation === value?.operation &&
    (value === undefined ||
      (value.graph.nodes.length <= (row?.graphNodeLimit ?? 8) &&
        value.graph.edges.length <= (row?.graphEdgeLimit ?? 8)))
  );
}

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
      graph.nodes.length > nodeCap ||
      graph.edges.length > edgeCap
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
    return canonicalJson(value, packet).length;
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
        canonicalJson(requested, packet) === canonicalJson(proposed, packet);
}
