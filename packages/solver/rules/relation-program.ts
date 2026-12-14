import type { Catalog, GenerationIR, LocalRule, Term } from "@scenurgy/contracts";

/** The host can publish only a specific preregistered hard effect, never a whole class of predicates. */
export interface CatalogRelationTrigger {
  /** Qualified ID of the installed catalog rule. */
  readonly rule: string;
  /** Local ID of the nonreplaceable hard/invariant effect in that rule. */
  readonly effect: string;
}

/** An admitted endpoint is either a declared role or the exact member bound by this rule. */
export type RelationEndpoint = Extract<Term, { readonly kind: "role" | "variable" }>;

/** Checked, normalized join metadata; never a second expression language. */
export interface RelationPublication {
  /** Canonical directed relationship symbol from the effect's top-level call. */
  readonly relation: string;
  /** Source and destination retain the authored order; do not implicitly invert edges. */
  readonly owner: RelationEndpoint;
  readonly member: RelationEndpoint;
  /** Admitted type guaranteed for the member, not necessarily its most specific runtime type. */
  readonly memberType: string;
}

/**
 * Prepare the order once for a pinned session. The dependency graph is bipartite:
 * a producer releases its relation, then that relation releases all waiting
 * consumers. This costs O(rules + publications), not producers × consumers.
 * Guards, predicates, and negation never read this view; only positive top-level
 * membership introduces a dependency, so cycle detection cannot miss a negative edge.
 * @param programs - Existing checked catalog rules.
 * @param releasedBy - Distinct relation symbols each rule may publish.
 * @returns A deterministic, nonrecursive schedule or a configuration error for a cycle.
 */
function stratify(
  programs: readonly LocalRule[],
  releasedBy: ReadonlyMap<string, ReadonlySet<string>>,
): readonly LocalRule[] {
  const remaining = new Map<string, number>();
  for (const relations of releasedBy.values())
    for (const relation of relations) remaining.set(relation, (remaining.get(relation) ?? 0) + 1);
  const waiting = new Map<string, LocalRule[]>();
  const ordered: LocalRule[] = [];
  // Stable order makes the first sufficient proof reproducible across manifests.
  for (const program of [...programs].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))) {
    const relation = program.collection.via;
    if (!remaining.has(relation)) ordered.push(program);
    else {
      const bucket = waiting.get(relation) ?? [];
      bucket.push(program);
      waiting.set(relation, bucket);
    }
  }
  for (const producer of ordered) {
    for (const relation of releasedBy.get(producer.id) ?? []) {
      const count = (remaining.get(relation) ?? 0) - 1;
      remaining.set(relation, count);
      // Array iteration includes appended rows; no recursion, edge matrix or iterative re-firing.
      if (count === 0) ordered.push(...(waiting.get(relation) ?? []));
    }
  }
  if (ordered.length !== programs.length) throw new RangeError("Cyclic catalog relation triggers");
  return Object.freeze(ordered);
}

/** Immutable effect whitelist and scheduling plan for compiled, scoped catalog rules. */
export class RelationRuleProgram {
  /** Producers precede every possible consumer of their direct relation. */
  public readonly ordered: readonly LocalRule[];
  private readonly outputs = new Map<string, Map<string, RelationPublication>>();

  /**
   * @param catalog - Exact lock and setting availability validated by the catalog overlay.
   * @param ir - Role types and context for these already compiled programs.
   * @param rules - Detached immutable programs whose metadata matches the lock.
   * @param triggers - Host-owned positive effects; director rules or overrides cannot publish.
   * @param programRoles - Optional pack-local formal types used to admit the compiled rule operands.
   */
  public constructor(
    public readonly catalog: Catalog,
    ir: GenerationIR,
    rules: readonly LocalRule[],
    triggers: readonly CatalogRelationTrigger[],
    programRoles?: ReadonlyMap<string, string>,
  ) {
    if (triggers.length > 1024) throw new RangeError("Catalog relation trigger budget exceeded");
    const programs = new Map(rules.map((rule) => [rule.id, rule]));
    const roles =
      programRoles ?? new Map<string, string>(ir.entities.map((role) => [role.id, role.type]));
    const releases = new Map<string, Set<string>>();
    for (const trigger of triggers) {
      const rule = programs.get(trigger.rule);
      const effect = rule?.derive.find((item) => item.id === trigger.effect);
      if (rule === undefined || effect === undefined)
        throw new RangeError("Unknown catalog relation trigger");
      const schema = catalog
        .resolve(rule.id, "rule", ir.context, "/catalogRules/relationTriggers")
        .effects?.find((item) => item.id === trigger.effect);
      const term = effect.expression;
      if (effect.strength !== "hard" || schema?.replaceable !== false || term.kind !== "call")
        throw new RangeError("Relation trigger must be a nonreplaceable hard effect");
      const signature = catalog.resolve(
        term.op,
        "operation",
        ir.context,
        "/catalogRules/relationTriggers",
      ).signature;
      const [owner, member] = term.args;
      if (
        signature?.relation?.traversal !== "direct" ||
        signature.result.kind !== "boolean" ||
        signature.args.length !== 2 ||
        signature.args.some((arg) => arg.kind !== "entity") ||
        term.args.length !== 2 ||
        !isEndpoint(owner) ||
        !isEndpoint(member)
      )
        throw new RangeError("Expected a positive direct relation between bound identities");
      const typeOf = (endpoint: RelationEndpoint): string | undefined =>
        endpoint.kind === "role"
          ? roles.get(endpoint.ref)
          : endpoint.binding === rule.binding
            ? rule.collection.type
            : undefined;
      const memberType = typeOf(member);
      if (memberType === undefined || typeOf(owner) === undefined)
        throw new RangeError("Unbound catalog relation trigger endpoint");
      const outputs = this.outputs.get(rule.id) ?? new Map<string, RelationPublication>();
      if (outputs.has(trigger.effect)) throw new RangeError("Duplicate catalog relation trigger");
      outputs.set(trigger.effect, { relation: term.op, owner, member, memberType });
      this.outputs.set(rule.id, outputs);
      const relations = releases.get(rule.id) ?? new Set<string>();
      relations.add(term.op);
      releases.set(rule.id, relations);
    }
    this.ordered = stratify(rules, releases);
  }

  /**
   * @param rule - Qualified catalog program; local request callers are never publishers.
   * @param effect - Grounded effect ID.
   * @returns Validated publication metadata, if explicitly enabled at this lock.
   */
  public publication(rule: string, effect: string): RelationPublication | undefined {
    return this.outputs.get(rule)?.get(effect);
  }
}

/** @param term - Admitted operand. @returns True only for a bare entity identity, never a property or computed value. */
function isEndpoint(term: Term | undefined): term is RelationEndpoint {
  return (
    (term?.kind === "role" || term?.kind === "variable") &&
    term.domain.kind === "entity" &&
    term.path.length === 0
  );
}
