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
  const attached = new Map<string, Commitment>();
  if (!operations.size) return attached;
  const role = (term?: Term) => {
    ensure(term?.kind === "role" && !term.path.length);
    return term.ref;
  };
  let bytes = 0;
  for (const { expression, strength } of ir.constraints) {
    if (expression.kind !== "call" || !operations.has(expression.op)) continue;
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
    ensure(
      stock.rows.some((row) => acceptsGraph(row, value)),
      "BudgetExceeded",
    );
    const n = topologySize(value);
    ensure(n && (bytes += n) <= topologyBytes, "BudgetExceeded");
    const prior = attached.get(target);
    ensure(!prior || sameTopology(prior, value), "RejectedAssignment");
    attached.set(target, value);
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
