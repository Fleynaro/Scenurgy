import { author, canonicalJson, parseLocalId } from "@scenurgy/contracts";
import type { BoundedGraph, GenerationIR, ShapeDraft, SymbolDefinition } from "@scenurgy/contracts";
import { fields, type readWire, reject, wireLimits, writeMembers } from "./wire";

type Wire = ReturnType<typeof readWire>;
/** A detached UI edit. Only the shape reference goes in args; graph data
 * lives in the ordinary shared request shape namespace. */
export interface GraphEdit {
  readonly name: string;
  readonly graph: Extract<ShapeDraft, { kind: "graph" }>;
}

/** @param wire - Previously admitted full source. @returns Direct and nested
 * shape users, including local rule effects and overrides. A topology owned by
 * another row must never be modified when this row is edited. */
function references(wire: Wire) {
  const count = new Map<string, number>();
  function visit(node: unknown) {
    if (!node || typeof node !== "object") return;
    if ("shape" in node && typeof node.shape === "string")
      count.set(node.shape, (count.get(node.shape) ?? 0) + 1);
    for (const value of Object.values(node)) visit(value);
  }
  visit(wire.value);
  return count;
}

/** @param wire - Exact admitted draft. @param ir - Frozen typed projection.
 * @returns Scoped choices and a free shape ID. Read only when a direct graph
 * operand appears; callers never receive mutable aliases to source values. */
export function graphOptions(wire: Wire, ir: GenerationIR) {
  const used = references(wire),
    shapes = ir.shapes;
  let suffix = 1;
  while (Object.hasOwn(shapes, "graph-" + String(suffix))) suffix++;
  return {
    fresh: "graph-" + String(suffix),
    choices: Object.entries(shapes).flatMap(([name, graph]) =>
      graph.kind === "graph"
        ? [
            {
              name,
              graph,
              value: JSON.stringify(author.shape(name)),
              shared: (used.get(name) ?? 0) > 1,
            },
          ]
        : [],
    ),
  };
}
export type GraphInput = ReturnType<typeof graphOptions> & { kind: "graph"; value: string };

/** @param wire - Original request; never changed in place. @param def - Catalog signature.
 * @param original - Direct operands of the replaced row iff the operation matches.
 * @param input - Lexical terms or newly named shape operands.
 * @returns Wire terms and, only for inline edits, a new shapes object. Changing an
 * existing graph is allowed solely through the one original direct reference.
 * New references, or edits to shared graphs, need a distinct copy instead. */
export function composeGraphs(
  wire: Wire,
  def: SymbolDefinition,
  original: readonly string[] | undefined,
  input: readonly (string | GraphEdit)[],
) {
  const fresh = new Map<string, string>();
  const shapes = fields(wire.value.shapes ?? {}, "/shapes");
  let units = 0;
  let counts: ReturnType<typeof references> | undefined;
  const args = input.map((edit, i) => {
    if (typeof edit === "string") return edit;
    const path = "/args/" + String(i);
    if (def.signature?.args[i]?.kind !== "graph" || def.signature.binder)
      return reject("A graph requires a direct graph argument.", path);
    const name = parseLocalId(edit.name, path + "/name");
    const ref = JSON.stringify(author.shape(name));
    if (fresh.has(name)) return reject("Use a distinct name for each new graph.", path);
    if (Object.hasOwn(shapes, name)) {
      counts ??= references(wire);
      if (
        original?.[i] !== ref ||
        counts.get(name) !== 1 ||
        fields(shapes[name], path).kind !== "graph"
      )
        return reject("That shape already exists. Give the copy a different name.", path);
    }
    if (
      edit.graph.nodes.length > wireLimits.maxArrayItems ||
      edit.graph.edges.length > wireLimits.maxArrayItems
    )
      return reject("Graph exceeds the editor budget.", path);
    if (!edit.graph.nodes.length) return reject("Add at least one node.", path);
    const fragment = canonicalJson(edit.graph, wireLimits);
    units += fragment.length;
    if (units > wireLimits.maxBytes) return reject("Graphs exceed the editor budget.", path);
    fresh.set(name, fragment);
    return ref;
  });
  if (!fresh.size) return { args };
  const members = new Map(
    Object.entries(shapes).map(([name, data]) => [name, wire.encode(data, "/shapes/" + name)]),
  );
  for (const [name, fragment] of fresh) members.set(name, fragment);
  return { args, shapes: writeMembers([...members]) };
}

/** Metadata-only pack advice. It may decline an edit but grants no authority. */
export type GraphIssue = (
  op: string,
  graph: BoundedGraph,
  strength: string,
  ownerType?: string,
) => string | undefined;

/** @param ir - Candidate already admitted by the shared public gateway.
 * @param id - Edited predicate, not its position after normalization.
 * @param issue - Host-installed structural checks, never obtained from the wire.
 * These diagnostics do not attempt to fit geometry or authorize publication. */
export function checkGraphEdit(ir: GenerationIR, id: string, issue: GraphIssue) {
  const row = ir.constraints.find((c) => c.id === id);
  if (row?.expression.kind !== "call") return;
  const { args, op } = row.expression;
  const role = args[0];
  const owner =
    role?.kind === "role" && !role.path.length
      ? ir.entities.find((e) => e.id === role.ref)?.type
      : undefined;
  for (const [i, term] of args.entries()) {
    if (term.kind !== "shape") continue;
    const shape = ir.shapes[term.shape];
    if (shape?.kind !== "graph") continue;
    const problem = issue(op, shape, row.strength, owner);
    if (problem) return reject(problem, "/args/" + String(i));
  }
}
