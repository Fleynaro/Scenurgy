import type { Catalog, GenerationIR, Term } from "@scenurgy/contracts";
import type { SiteItem, SiteRequest, SiteStockRegistry } from "@scenurgy/settlement-pack";
import { acceptsGraph, sameTopology, topologyBytes, topologySize } from "../../site/topology";
import { ensure } from "./survey";

type Commitment = NonNullable<SiteItem["topology"]>;

/** @param ir - Typed shapes under this command's own authority.
 * @param catalog - Authenticated provider descriptors.
 * @param stock - Trusted, immutable operation-to-constructor membership.
 * @returns Only direct, immutable inputs. Local rules, expansions and a
 * worker's realized room inventory never authorize a different topology. */
export function componentGraphs(ir: GenerationIR, catalog: Catalog, stock: SiteStockRegistry) {
  const operations = new Set(
    stock.rows.flatMap((r) => (r.graphOperation ? [r.graphOperation] : [])),
  );
  const selectors = new Set(
    stock.rows.flatMap((r) => (r.graphSelection ? [r.graphSelection.operation] : [])),
  );
  const selections = new Map<string, Commitment>();
  const attached = new Map<string, Commitment>();
  if (!operations.size) return attached;
  const role = (term?: Term) => {
    ensure(term?.kind === "role" && !term.path.length);
    return term.ref;
  };
  let bytes = 0;
  for (const { expression, strength } of ir.constraints) {
    if (
      expression.kind !== "call" ||
      !(operations.has(expression.op) || selectors.has(expression.op))
    )
      continue;
    const { op, args } = expression;
    const sig = catalog.resolve(op, "operation", ir.context, "/site/topology").signature;
    ensure(
      strength === "hard" &&
        args.length === 2 &&
        sig?.args.length === 2 &&
        sig.args[0]?.kind === "entity" &&
        sig.args[1]?.kind === "graph" &&
        sig.result.kind === "boolean",
    );
    const target = role(args[0]),
      shape = args[1];
    ensure(shape?.kind === "shape");
    const graph = ir.shapes[shape.shape];
    ensure(graph?.kind === "graph");
    const value = { operation: op, graph };
    const subset = selectors.has(op);
    ensure(
      stock.rows.some((row) =>
        subset
          ? row.graphSelection?.operation === op &&
            graph.edges.length <= row.graphSelection.maxEdges
          : acceptsGraph(row, value),
      ),
      "BudgetExceeded",
    );
    const n = topologySize(value);
    ensure(n && (bytes += n) <= topologyBytes, "BudgetExceeded");
    const table = subset ? selections : attached;
    const prior = table.get(target);
    ensure(!prior || sameTopology(prior, value), "RejectedAssignment");
    table.set(target, value);
  }
  // Predicates can precede their base graph in the command. Bind by owner
  // and literal edge identity, never by relative order, reachability or
  // a suggestive name. No second set of coordinates is admitted.
  for (const [id, { operation, graph }] of selections) {
    const owner = attached.get(id);
    ensure(
      owner && owner.graph.directed === graph.directed && graph.edges.length > 0,
      "RejectedAssignment",
    );
    const links = new Map(owner.graph.edges.map((e) => [e.id, e]));
    const nodes = new Set<string>();
    for (const edge of graph.edges) {
      const ref = links.get(edge.id);
      ensure(ref && edge.from === ref.from && edge.to === ref.to, "RejectedAssignment");
      nodes.add(edge.from);
      nodes.add(edge.to);
    }
    // Gateway normalization already proved every endpoint in graph.nodes.
    ensure(nodes.size === graph.nodes.length, "RejectedAssignment");
    const qualified = { ...owner, selection: { operation, edges: graph.edges.map((e) => e.id) } };
    ensure(
      stock.rows.some((row) => acceptsGraph(row, qualified)),
      "RejectedAssignment",
    );
    ensure(topologySize(qualified), "BudgetExceeded");
    attached.set(id, qualified);
  }
  // Apply dimensions only after resolving selectors and full graphs, so
  // constraint order can never select a different owner or physical member.
  const footprints = new Set(
    stock.rows.flatMap((r) => (r.graphFootprint ? [r.graphFootprint] : [])),
  );
  if (footprints.size) {
    type Pin = NonNullable<Commitment["footprints"]>["nodes"][number];
    const demands = new Map<string, { operation: string; nodes: Map<string, Pin> }>();
    for (const { expression, strength } of ir.constraints) {
      if (expression.kind !== "call" || !footprints.has(expression.op)) continue;
      const { op, args } = expression;
      const [target, name, profile, width, depth] = args;
      const id = role(target),
        owner = attached.get(id);
      ensure(
        owner &&
          strength === "hard" &&
          args.length === 5 &&
          name?.kind === "literal" &&
          typeof name.value === "string" &&
          owner.graph.nodes.some((node) => node === name.value) &&
          profile?.kind === "literal" &&
          typeof profile.value === "string" &&
          width?.kind === "quantity" &&
          width.value.unit === "m" &&
          width.value.value > 0 &&
          depth?.kind === "quantity" &&
          depth.value.unit === "m" &&
          depth.value.value > 0,
        "RejectedAssignment",
      );
      const pin = {
        node: name.value,
        profile: profile.value,
        widthM: width.value.value,
        depthM: depth.value.value,
      };
      const record = demands.get(id) ?? { operation: op, nodes: new Map<string, Pin>() };
      const old = record.nodes.get(pin.node);
      // No unit-dependent rounding, tolerance or last-value-wins at this
      // boundary. A millimetre authored twice in different units is still
      // the same pin only if the normalized quantities actually agree.
      ensure(
        record.operation === op &&
          (!old ||
            (old.profile === pin.profile &&
              old.widthM === pin.widthM &&
              old.depthM === pin.depthM)),
        "RejectedAssignment",
      );
      record.nodes.set(pin.node, pin);
      demands.set(id, record);
    }
    for (const [id, record] of demands) {
      const owner = attached.get(id);
      ensure(owner);
      const nodes = [...record.nodes.values()].sort((a, b) => (a.node < b.node ? -1 : 1));
      const qualified = { ...owner, footprints: { operation: record.operation, nodes } };
      ensure(
        stock.rows.some((r) => acceptsGraph(r, qualified)),
        "RejectedAssignment",
      );
      const n = topologySize(qualified);
      // Charge the extra canonical payload once, preserving the historical
      // accounting of the uncompressed primary and edge selector graphs.
      ensure(n && (bytes += n - topologySize(owner)) <= topologyBytes, "BudgetExceeded");
      attached.set(id, qualified);
    }
  }
  return attached;
}

/** @param ir - Reauthenticated original ticket, before existence or provider search.
 * @param request - Independent recovered projection. @param stock - Exact suppliers.
 * @param catalog - Exact authority. Rejoin by role, never by node order.
 * A declared storey demand is bound along with its component graph: substituting
 * a flat route must fail even if a fresh solution would fit the same envelope. */
export function checkComponentGraphs(
  ir: GenerationIR,
  request: SiteRequest,
  stock: SiteStockRegistry,
  catalog: Catalog,
) {
  const graphs = componentGraphs(ir, catalog, stock);
  const byId = new Map(request.items.map((i) => [i.id, i]));
  for (const { expression } of ir.constraints) {
    if (expression.kind !== "call" || expression.op !== "site:floors") continue;
    const [a, b] = expression.args;
    if (a?.kind === "role" && graphs.has(a.ref))
      ensure(b?.kind === "literal" && byId.get(a.ref)?.floors === b.value);
  }
  for (const item of request.items) {
    const graph = graphs.get(item.id);
    ensure(acceptsGraph(stock.form(item.form), graph) && sameTopology(graph, item.topology));
    graphs.delete(item.id);
  }
  ensure(!graphs.size);
}
