import { freezeData, parseLocalId } from "@scenurgy/contracts";
import type { Constraint, GenerationIR, LocalId, Term } from "@scenurgy/contracts";
import type { SitePopulation } from "../../site/model";
import type { SiteProviderPack } from "./installation";
import { ensure } from "./survey";

export const walkNetworkOperation = "walknet:connect";

/** A graph of unsolved pedestrian terminals, distinct from a graph of
 * specified connections. The exact installation grants the reader, not
 * the submitted graph or an arbitrary copy of its symbol declaration. */
export const walkNetworkSitePack: SiteProviderPack = freezeData({
  namespace: "walknet",
  version: "1.0.0",
  recipes: [],
  symbols: [
    {
      id: walkNetworkOperation,
      kind: "operation",
      label: "Connect all selected places with pedestrian routes",
      signature: { args: [{ kind: "graph" }], result: { kind: "boolean" } },
    },
  ],
  usage: {
    [walkNetworkOperation]:
      "Use an undirected graph with at least one role in nodes and an empty edges array. Every member of each listed population participates. The engine chooses the roads. For a separately required connection or crossing, use the ordinary site:network or crossing operation.",
  },
});

interface Demand {
  readonly id: LocalId;
  readonly nodes: readonly LocalId[];
  readonly clause: Constraint;
}

/** Consume only this operator's dedicated node list before ordinary quantity
 * expansion. Leaving a population ID in an authored edge would accidentally
 * bind that edge to the first anonymous member.
 * @param ir - Authenticated original command. @param debit - Shared work.
 * @returns Unmodified prior grammar plus isolated connected-component goals. */
export function walkNetworkSource(ir: GenerationIR, debit: (n: number) => void) {
  const input = ir.constraints.filter(
    (c) => c.expression.kind === "call" && c.expression.op === walkNetworkOperation,
  );
  const demands = new Map<LocalId, Demand>();
  if (!input.length) return { ir, demands };
  const roles = new Set(ir.entities.map((r) => r.id));
  for (const clause of input) {
    const call = clause.expression;
    ensure(call.kind === "call" && clause.strength === "hard");
    const operand = call.args[0];
    ensure(operand?.kind === "shape");
    const graph = ir.shapes[operand.shape];
    ensure(
      graph?.kind === "graph" &&
        !graph.directed &&
        graph.edges.length === 0 &&
        graph.nodes.length > 0,
      "RejectedAssignment",
    );
    debit(graph.nodes.length + 1);
    ensure(
      graph.nodes.every((n) => roles.has(n)),
      "RejectedAssignment",
    );
    demands.set(operand.shape, { id: operand.shape, nodes: graph.nodes, clause });
  }
  const used = (t: Term): boolean =>
    t.kind === "shape"
      ? demands.has(t.shape)
      : t.kind === "call"
        ? t.args.some(used)
        : t.kind === "quantifier" && (used(t.collection) || used(t.predicate));
  const taken = new Set(input);
  const kept = ir.constraints.filter((c) => !taken.has(c));
  ensure(kept.every((c) => !used(c.expression)));
  ensure(
    !ir.rules.some((r) => (r.guard && used(r.guard)) || r.derive.some((c) => used(c.expression))),
  );
  const owned = new Set<string>(demands.keys());
  const shapes = Object.fromEntries(Object.entries(ir.shapes).filter(([id]) => !owned.has(id)));
  return { ir: { ...ir, constraints: kept, shapes }, demands };
}

export function walkPairKey(from: string, to: string): string {
  return from < to ? from + "/" + to : to + "/" + from;
}

/** Compile logically equivalent sparse connectivity requirements. First
 * connect each population's members, then join its representative to the
 * other selected places. Requesting a component does not request direct
 * roads for any pair: the ordinary road search may share any useful path.
 * @param ir - One enumerated inventory. @param demands - Original node sets.
 * @param groups - Exact counted and explicitly named members. @param debit - Shared work.
 * @returns A linear number of distinct ordinary road requirements, without a path,
 * new construction role, terrain permission, or second geometric solver. */
export function groundWalkNetwork(
  ir: GenerationIR,
  demands: ReadonlyMap<LocalId, Demand>,
  groups: readonly (Pick<SitePopulation, "role"> & {
    readonly ids: readonly LocalId[];
    readonly members: readonly LocalId[];
  })[],
  debit: (n: number) => void,
) {
  if (!demands.size) return ir;
  const population = new Map(groups.map((group) => [group.role, group]));
  const parent = new Map<LocalId, LocalId>();
  const root = (node: LocalId): LocalId => {
    let current = node;
    for (;;) {
      debit(1);
      const next = parent.get(current);
      if (next === undefined) return current;
      const previous = parent.get(next);
      if (previous !== undefined) parent.set(current, previous);
      current = next;
    }
  };
  const constraints = [...ir.constraints],
    shapes = { ...ir.shapes };
  for (const { id, nodes, clause } of demands.values()) {
    const all = new Set<LocalId>();
    const edges: { id: LocalId; from: LocalId; to: LocalId }[] = [];
    const join = (a: LocalId, b: LocalId) => {
      const p = root(a),
        q = root(b);
      if (p === q) return;
      parent.set(q, p);
      const from = a < b ? a : b,
        to = a < b ? b : a;
      edges.push({ id: parseLocalId("branch." + String(edges.length + 1), ""), from, to });
    };
    let hub: LocalId | undefined;
    for (const node of nodes) {
      const group = population.get(node),
        members = group ? [...group.ids].sort() : [node],
        anchor = group?.members.slice().sort()[0] ?? members[0];
      ensure(anchor);
      debit(members.length + 1);
      for (const member of members) {
        all.add(member);
        if (member !== anchor) join(anchor, member);
      }
      if (hub !== undefined) join(hub, anchor);
      else hub = anchor;
    }
    // All pair conditions retain the original geometry term and identity.
    // No extra synthetic constraint IDs can shadow authored requirements.
    const expression = clause.expression;
    ensure(expression.kind === "call");
    shapes[id] = { kind: "graph", directed: false, nodes: [...all].sort(), edges };
    constraints.push({ ...clause, expression: { ...expression, op: "site:network" } });
  }
  return { ...ir, constraints, shapes };
}
