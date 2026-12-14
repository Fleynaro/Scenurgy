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
type GraphOffer = Pick<
  SiteStockRecipe,
  "graphOperation" | "graphNodeLimit" | "graphEdgeLimit" | "graphSelection" | "graphFootprint"
>;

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
  const subset = value?.selection;
  if (Object.is(subset, null) || (subset !== undefined && !array(subset.edges))) return false;
  return (
    row?.graphOperation === value?.operation &&
    (value === undefined ||
      (value.graph.nodes.length <= (row?.graphNodeLimit ?? 8) &&
        value.graph.edges.length <= (row?.graphEdgeLimit ?? 8) &&
        (value.footprints === undefined ||
          (row?.graphFootprint !== undefined &&
            !Object.is(value.footprints, null) &&
            value.footprints.operation === row.graphFootprint)) &&
        (value.selection === undefined ||
          (row?.graphSelection?.operation === value.selection.operation &&
            value.selection.edges.length <= row.graphSelection.maxEdges))))
  );
}

/** @param value - Detached role input, potentially from another realm.
 * @returns Exact UTF-8 size of a canonical, closed graph or zero on refusal.
 * No caller may use array order to remap a socket on replay. The individual
 * provider, not this common boundary, decides which graphs are embeddable. */
export function topologySize(value: Topology): number {
  try {
    const { operation, graph, selection, footprints } = value;
    const kind: unknown = graph.kind;
    if (
      parseSymbol(operation, "").length > 192 ||
      Object.keys(value).length !==
        2 + Number(selection !== undefined) + Number(footprints !== undefined) ||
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
    if (selection !== undefined) {
      if (
        Object.keys(selection).length !== 2 ||
        parseSymbol(selection.operation, "").length > 192 ||
        selection.operation === operation ||
        !array(selection.edges) ||
        !selection.edges.length ||
        selection.edges.length > graph.edges.length
      )
        return 0;
      // Both lists are canonical. A monotonic merge also rejects repeats,
      // unknown IDs and permutations without allocating a second index.
      let cursor = 0;
      for (const id of selection.edges) {
        while (cursor < graph.edges.length && graph.edges[cursor]?.id !== id) cursor++;
        if (cursor++ >= graph.edges.length) return 0;
      }
    }
    if (footprints !== undefined) {
      if (
        Object.keys(footprints).length !== 2 ||
        parseSymbol(footprints.operation, "").length > 192 ||
        footprints.operation === operation ||
        footprints.operation === selection?.operation ||
        !array(footprints.nodes) ||
        !footprints.nodes.length ||
        footprints.nodes.length > nodes.size
      )
        return 0;
      before = "";
      for (const entry of footprints.nodes) {
        if (
          Object.keys(entry).length !== 4 ||
          !nodes.has(entry.node) ||
          entry.node <= before ||
          !parseLocalId(entry.profile, "") ||
          !Number.isFinite(entry.widthM) ||
          entry.widthM <= 0 ||
          !Number.isFinite(entry.depthM) ||
          entry.depthM <= 0
        )
          return 0;
        before = entry.node;
      }
    }
    // Identifiers, profiles, canonical lengths and the fixed wire keys are
    // all ASCII; code units therefore equal the actual UTF-8 byte count.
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
