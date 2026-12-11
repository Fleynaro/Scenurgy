import type { Constraint, GenerationIR, RequestShape, Term } from "@scenurgy/contracts";
import type { GenerationEvidence, RuleEffect } from "@scenurgy/generation/planning";

/** A provenance link can originate at a role or at a constraint with the same spelling. */
type Reference = { readonly kind: "role" | "constraint"; readonly id: string };
export interface GroundedEffect extends RuleEffect {
  /** The premises are clickable even if they were themselves derived. */
  readonly premises?: readonly Reference[];
  readonly result?: Reference;
}

/** @param text - Registered ID or display label.
 * @returns A compact display alternative. Exact names are retained separately for lookup. */
export function human(text: string): string {
  const name = text
    .slice(text.indexOf(":") + 1)
    .replace(/([a-z])([A-Z])/gu, "$1 $2")
    .replace(/[._-]+/gu, " ");
  return name.slice(0, 1).toUpperCase() + name.slice(1);
}

/** @param term - Admitted operand with typed, canonical values.
 * @returns Plain text following argument order, with units and lexical variables intact. */
export function expression(term: Term): string {
  switch (term.kind) {
    case "call":
      return human(term.op) + "(" + term.args.map(expression).join(", ") + ")";
    case "role":
      return [term.ref, ...term.path].join(".");
    case "variable":
      return "$" + [term.binding, ...term.path].join(".");
    case "shape":
      return "#" + term.shape;
    case "collection":
      return term.owner + " → " + term.via + " (" + term.type + ")";
    case "quantifier":
      return (
        term.mode +
        " $" +
        term.binding +
        " in " +
        expression(term.collection) +
        " · " +
        expression(term.predicate)
      );
    case "metric":
      return term.metric + " ± " + String(term.tolerance.value) + " " + term.tolerance.unit;
    case "literal":
      return JSON.stringify(term.value);
    case "quantity":
      return String(term.value.value) + " " + term.value.unit;
  }
}

/** @param shape - Confirmed spatial input. @returns A summary in canonical metres or channel units. */
export function shapeSummary(shape: RequestShape) {
  switch (shape.kind) {
    case "point":
      return shape.position.join(", ") + " m";
    case "volume":
      return "[" + shape.min.join(", ") + "] → [" + shape.max.join(", ") + "] m";
    case "graph":
      return String(shape.nodes.length) + " nodes · " + String(shape.edges.length) + " edges";
    case "path":
    case "region":
      return String(shape.vertices.length) + " vertices";
    case "field":
      return (
        shape.channel +
        " · " +
        String(shape.samples.length) +
        " samples · " +
        String(shape.cellSize) +
        " m cells"
      );
  }
}

/** @param term - A normalized expression. @returns Only named roles, never a string
 * literal, local variable or operation whose spelling happens to equal an entity ID. */
export function references(term: Term): string[] {
  switch (term.kind) {
    case "role":
      return [term.ref];
    case "collection":
      return term.ownerKind === "role" ? [term.owner] : [];
    case "quantifier":
      return [...references(term.collection), ...references(term.predicate)];
    case "call":
      return term.args.flatMap(references);
    default:
      return [];
  }
}

/** @param evidence - Verified, selected branch only.
 * @returns One entry per supported output or covered authored slot, plus the actually
 * grounded nonconstructive effects. Multiple facts can share a firing. These counts
 * intentionally measure evidence records, never solver iterations or work. */
export function traceEffects(evidence?: GenerationEvidence): GroundedEffect[] {
  const expanded = evidence?.expanded;
  if (!expanded) return [...(evidence?.effects ?? [])];
  const terms = new Map<string, Constraint>(expanded.ir.constraints.map((c) => [c.id, c]));
  const roles = new Map<string, string>(expanded.ir.entities.map((r) => [r.id, r.type]));
  function describe(ref: Reference): string {
    const constraint = terms.get(ref.id);
    if (ref.kind === "constraint") return constraint ? expression(constraint.expression) : ref.id;
    return ref.id + " · " + (roles.get(ref.id) ?? "role");
  }
  function involved(ref: Reference): string[] {
    const constraint = terms.get(ref.id);
    return ref.kind === "role" ? [ref.id] : constraint ? references(constraint.expression) : [];
  }
  // Repeated equal roots and nested positive conjuncts share a node. Never
  // discard the noncanonical input IDs or infer a root by parsing a generated name.
  const roots = new Map(expanded.provenance.map((n) => [n.kind + "/" + n.id, n.roots]));
  function withRoots(refs: readonly Reference[]) {
    return refs.flatMap((ref) => [
      ref,
      ...(roots.get(ref.kind + "/" + ref.id) ?? [])
        .filter((id) => id !== ref.id)
        .map((id) => ({ kind: ref.kind, id })),
    ]);
  }
  const effects: GroundedEffect[] = [];
  for (const node of expanded.provenance) {
    const result = { kind: node.kind, id: node.id };
    for (const support of node.supports) {
      const premises = [
        support.source,
        ...(support.via ? [support.via] : []),
        ...(support.also ?? []),
      ];
      effects.push({
        rule: support.rule,
        kind: "pack",
        roles: [...new Set([...premises, result].flatMap(involved))],
        description: premises.map(describe).join(" + ") + " → " + describe(result),
        premises: withRoots(premises),
        result,
        detail: { support, result },
      });
    }
    for (const match of node.authoredBindings ?? []) {
      const premises = [result, match.edge, ...(match.typeProofs ?? [])];
      effects.push({
        rule: match.rule,
        kind: "pack",
        roles: [
          ...new Set([
            match.role,
            ...premises.flatMap(involved),
            ...(match.owner ? [match.owner] : []),
          ]),
        ],
        description:
          describe(result) + " → Slot covered by " + describe({ kind: "role", id: match.role }),
        premises: withRoots(premises),
        detail: match,
      });
    }
  }
  return [
    ...effects,
    ...evidence.effects.map((effect) =>
      effect.premises ? { ...effect, premises: withRoots(effect.premises) } : effect,
    ),
  ];
}

/** @param ir - Original normalized request. @param term - Normalized root expression.
 * @returns Spatial operands with exact input geometry. Shape IDs are distinct from roles. */
export function spatialInputs(ir: GenerationIR, term: Term): string[] {
  if (term.kind === "shape" && ir.shapes[term.shape]) return [term.shape];
  if (term.kind === "quantifier") return spatialInputs(ir, term.predicate);
  return term.kind === "call" ? term.args.flatMap((arg) => spatialInputs(ir, arg)) : [];
}
