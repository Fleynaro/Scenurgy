import type { Catalog, Constraint, Term } from "@scenurgy/contracts";
import type {
  ConstructiveRule,
  ConstructiveSlot,
  ConstructiveSupport,
  ExpandedConstructiveGoals,
} from "@scenurgy/solver";
import { siteRoot, siteRules, supportRelation } from "@scenurgy/settlement-pack";
import type { SiteRequest, SiteStockRegistry } from "@scenurgy/settlement-pack";
import type { RelationRecord } from "@scenurgy/world";
import { ensure } from "./survey";
import { supportsRelationalSiteSource } from "./relational-source-edition";
import { hasRetainedSourceCore } from "./source-core";

interface SiteActivation {
  /** The role operands of the referenced source constraint, not its own ID. */
  readonly owner: string;
  readonly member?: string;
}

/** Stored receipts are raw data even when the next reader has a typed plan. */
function isActivation(value: unknown): value is SiteActivation {
  return (
    typeof value === "object" &&
    value !== null &&
    "owner" in value &&
    typeof value.owner === "string" &&
    (!("member" in value) || typeof value.member === "string")
  );
}

/** Only the host supplies these reasons. A placement worker cannot claim it has
 * covered a rule by naming it. References are local to this one request. */
export interface SiteDecision {
  readonly id: string;
  readonly requested: string;
  readonly uses: readonly string[];
  readonly supports: readonly {
    readonly rule: string;
    readonly source: string;
    readonly via?: string;
    readonly also?: readonly string[];
    /** Present only when the exact source reader replays this constructive proof. */
    readonly grounding?: SiteActivation;
  }[];
}

/** @returns A direct normalized role identity, never a property or text term. */
const operand = (term: Term | undefined) =>
  term?.kind === "role" && !term.path.length ? term.ref : undefined;

/** @param source - Exact proof reference in this unique constructive closure.
 * @param rule - Pinned rule that matched it. @param calls - Grounded constraints.
 * @returns Matched formals, separate from the causal reference's identity. */
function groundProvenance(
  source: ConstructiveSupport["source"],
  rule: ConstructiveRule | undefined,
  calls: ReadonlyMap<string, Constraint>,
): SiteActivation | undefined {
  ensure(rule, "IncompleteContext");
  const { match } = rule;
  if (source.kind === "role" || match.kind === "scope") return;
  const premise = calls.get(source.id);
  const fact = premise?.expression;
  const operation =
    match.kind === "relation" ? match.operation : (match.operation ?? match.requestedBy);
  const count = match.kind === "relation" ? 2 : 1;
  ensure(
    premise?.strength === "hard" &&
      fact?.kind === "call" &&
      fact.op === operation &&
      fact.args.length === count,
    "IncompleteContext",
  );
  const first = operand(fact.args[0]);
  const second = count === 2 ? operand(fact.args[1]) : undefined;
  ensure(first && (count === 1 || (second && second !== first)), "IncompleteContext");
  return { owner: first, ...(second && { member: second }) };
}

/** @param expanded - Grounded requirements with the solver's support graph.
 * @param uses - Additional hard interfaces demanded of each role by unary operations.
 * @param authenticatedRules - Optional scene-owned proof profile; older receipts keep their shape.
 * @returns A compact audit of role selection, excluding the shared terrain role.
 * Preserve IDs even for generated roles so two identical seats remain distinguishable. */
export function explainSite(
  expanded: ExpandedConstructiveGoals,
  uses: ReadonlyMap<string, ReadonlySet<string>>,
  authenticatedRules?: readonly ConstructiveRule[],
) {
  const sources = new Map(
    expanded.provenance.filter((n) => n.kind === "role").map((n) => [n.id, n]),
  );
  // A declared role can also be chosen as a service peer. Its existence is a
  // root; the separately inferred directed edge carries the reason for its use.
  const constraints = new Map(
    expanded.provenance.filter((n) => n.kind === "constraint").map((n) => [n.id, n]),
  );
  const rules = authenticatedRules && new Map(authenticatedRules.map((r) => [r.id, r]));
  const calls = rules && new Map(expanded.ir.constraints.map((c) => [c.id as string, c]));
  const assignments = new Map<string, ConstructiveSupport[]>();
  for (const { id, expression } of expanded.ir.constraints) {
    if (expression.kind !== "call" || expression.op !== supportRelation) continue;
    const peer = expression.args[1];
    if (peer?.kind !== "role" || !sources.get(peer.ref)?.roots.length) continue;
    const proofs = constraints.get(id)?.supports;
    if (!proofs?.length) continue;
    const collected = assignments.get(peer.ref) ?? [];
    collected.push(...proofs);
    assignments.set(peer.ref, collected);
  }
  return expanded.ir.entities
    .filter((e) => e.type !== siteRoot)
    .map(({ id, type }): SiteDecision => {
      const node = sources.get(id);
      if (!node) throw Error("Missing constructive role");
      return {
        id,
        requested: type,
        uses: [...(uses.get(id) ?? [])].sort(),
        supports: [...node.supports, ...(assignments.get(id) ?? [])].map((s) => {
          const grounding = calls && groundProvenance(s.source, rules.get(s.rule), calls);
          return {
            rule: s.rule,
            source: s.source.id,
            ...(s.via && { via: s.via.id }),
            ...(s.also && { also: s.also.map((reference) => reference.id) }),
            ...(grounding && { grounding }),
          };
        }),
      };
    });
}

/** @param catalog - The same installation used by admission and binding verification.
 * @param request - Retained concrete offers. @param decisions - Durable rationale for each role.
 * @param edges - Positive service assignments checked separately against the entity graph.
 * @returns Whether the retained providers cover their requested interfaces and each
 * applicable service rule has a qualifying typed endpoint on this owner. No search or
 * role expansion occurs on restore. An incidental service on a provider is not a goal. */
export function checkSiteDecisions(
  catalog: Catalog,
  stock: SiteStockRegistry,
  request: SiteRequest,
  decisions: readonly SiteDecision[],
  edges: readonly RelationRecord[],
): boolean {
  const { rules, uses: siteUses } = stock.policy;
  if (!Array.isArray(decisions) || decisions.length !== request.items.length) return false;
  const providers = new Map<string, string>();
  for (const item of request.items) {
    const row = stock.form(item.form);
    if (!row) return false;
    providers.set(item.id, row.type);
  }
  for (const bound of request.typeLimits ?? [])
    if (
      !Number.isSafeInteger(bound.max) ||
      bound.max < 0 ||
      [...providers.values()].filter((t) => catalog.isSubtype(t, bound.type)).length > bound.max
    )
      return false;
  const allowGrounding =
    hasRetainedSourceCore(catalog) ||
    supportsRelationalSiteSource(catalog) ||
    (stock.hasMeasuredPairRules &&
      request.measurements?.some(({ peer }) => peer !== undefined) === true);
  const owners = new Set<string>();
  const members = new Map<string, Set<string>>();
  for (const edge of edges) {
    const parent = edge.from.slice(5),
      child = edge.to.slice(5);
    if (!providers.has(parent) || !providers.has(child)) return false;
    const group = members.get(parent) ?? new Set<string>();
    group.add(child);
    members.set(parent, group);
  }
  /** Verify a matched activation and its actual output edge. The independently
   * reconstructed source also joins this record to the exact command closure. */
  function groundedSlot(
    rule: ConstructiveRule,
    grounding: unknown,
    slot: ConstructiveSlot,
    output: string,
  ) {
    const { match } = rule;
    if (!allowGrounding || !isActivation(grounding)) return false;
    const first = providers.get(grounding.owner);
    if (!first || match.kind === "scope") return false;
    if (match.kind === "role") {
      if (!catalog.isSubtype(first, match.type) || grounding.member !== undefined) return false;
    } else {
      const peer = grounding.member;
      const other = peer && providers.get(peer);
      if (
        !peer ||
        !other ||
        match.operation !== supportRelation ||
        !members.get(grounding.owner)?.has(peer) ||
        !catalog.isSubtype(first, match.ownerType) ||
        !catalog.isSubtype(other, match.memberType)
      )
        return false;
    }
    if (slot.satisfiedBy?.operation !== supportRelation) return true;
    // Physical support can only attach to an actually matched formal here.
    // Do not infer another nested holder from a coincidentally compatible edge.
    const holder =
      slot.owner === "owner"
        ? grounding.owner
        : slot.owner === "member"
          ? grounding.member
          : undefined;
    return (
      holder !== undefined &&
      (slot.satisfiedBy.ownerArgument === 1
        ? members.get(output)?.has(holder)
        : members.get(holder)?.has(output)) === true
    );
  }
  for (const d of decisions as readonly SiteDecision[]) {
    const output = providers.get(d.id);
    if (
      !output ||
      owners.has(d.id) ||
      typeof d.requested !== "string" ||
      !Array.isArray(d.uses) ||
      !Array.isArray(d.supports) ||
      d.uses.length > siteUses.length ||
      d.supports.length >
        rules.reduce((n, r) => n + 1 + (r.additionalSlots?.length ?? 0), 0) * (1 + edges.length) ||
      !catalog.isSubtype(output, d.requested)
    )
      return false;
    owners.add(d.id);
    const required = new Set<string>([d.requested]);
    for (const use of d.uses as readonly string[]) {
      if (!siteUses.some((u) => u.type === use) || !catalog.isSubtype(output, use)) return false;
      required.add(use);
    }
    for (const evidence of d.supports as SiteDecision["supports"]) {
      const rule = rules.find((rule) => rule.id === evidence.rule);
      // A scope supplier has no owner edge. A directed slot must reproduce the
      // actual durable edge, even when another policy supported this same role.
      const slots = rule?.slot ? [rule.slot, ...(rule.additionalSlots ?? [])] : [];
      if (
        !rule ||
        !slots.some(
          (slot) =>
            catalog.isSubtype(output, slot.type) &&
            (evidence.grounding !== undefined
              ? groundedSlot(rule, evidence.grounding, slot, d.id)
              : slot.satisfiedBy?.operation !== supportRelation ||
                slot.owner !== "owner" ||
                members.get(evidence.source)?.has(d.id)),
        ) ||
        typeof evidence.source !== "string" ||
        (evidence.via !== undefined && typeof evidence.via !== "string") ||
        (evidence.also !== undefined &&
          (!Array.isArray(evidence.also) || evidence.also.some((id) => typeof id !== "string")))
      )
        return false;
    }
    for (const { match, slot } of siteRules) {
      if (match.kind !== "role" || !required.has(match.type)) continue;
      if (
        ![...(members.get(d.id) ?? [])].some((id) =>
          catalog.isSubtype(providers.get(id) ?? "", slot.type),
        )
      )
        return false;
    }
  }
  return true;
}
