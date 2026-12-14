import { canonicalJson } from "@scenurgy/contracts";
import type { Constraint,LocalRule } from "@scenurgy/contracts";
import type { EvaluationEnvironment,ExpressionEvaluator,Membership } from "../evaluation/evaluate";

/** A direct, positively required edge, not evidence that the relation already holds. */
export interface RelationAntecedent {
  /** Registered relation and exact ordered endpoint identities in this branch. */
  readonly relation: string;
  readonly owner: string;
  readonly member: string;
  /** Frozen role assignment of the branch where this support arose (shared, never copied per edge). */
  readonly roles: Readonly<Record<string, string>>;
  /** Immutable support that required this edge; may itself have earlier antecedents. */
  readonly support: RuleSupport;
}

/** Read projection for the single positive match only. Guards/effects always read the real environment. */
export interface PositiveRuleMatch {
  /** Bounded original membership plus positively required edges of the requested type. */
  readonly membership: Membership;
  /** Independent direct sources for each added member, shared rather than flattening the support DAG. */
  readonly antecedents: ReadonlyMap<string, readonly RelationAntecedent[]>;
}

/** One branch-local support, not an asserted World fact or a verified predicate. */
export interface RuleSupport {
  readonly key:string;
  readonly rule:string;
  readonly effect:string;
  readonly bindings:Readonly<Record<string,string>>;
  readonly assumptions:readonly string[];
  readonly constraint:Constraint;
  /** Positive scoped matches can have multiple independent sufficient activations. */
  readonly antecedents?: readonly RelationAntecedent[];
}

/** Unknown matches and guards retain an explicit conditional obligation. */
export interface PendingRule {
  readonly rule:string;
  readonly member?:string;
  readonly reason:"IncompleteMembership"|"UnknownGuard"|"UnknownMembership";
}

/** Hard caps on rule work within one attempt. */
export interface RuleExpansionLimits {
  /** Number of rule collections whose membership can be evaluated. */
  readonly maxRules: number;
  /** Number of known members whose guards can be checked. */
  readonly maxMatches: number;
  /** Number of support records that can be materialized. */
  readonly maxEffects: number;
  /** Maximum incumbent members + derived edge supports inspected by joins across the attempt. */
  readonly maxRelationVisits?: number;
}

/** Cumulative counters, including work performed for branches later discarded. */
export interface RuleWork {
  /** Collection evaluations already attempted. */
  readonly rules: number;
  /** Known members already inspected. */
  readonly matches: number;
  /** Support records already materialized. */
  readonly effects: number;
  /** Incumbent members and typed antecedents inspected by positive relation joins. */
  readonly relationVisits: number;
}

export type RuleExpansion =
  | {readonly kind:"Expanded";readonly supports:readonly RuleSupport[];readonly pending:readonly PendingRule[];readonly matches:number}
  | {readonly kind:"Unresolved";readonly reason:"RuleBudget"|"RelationJoinBudget";readonly matches:number};

/**
 * Ground request-local rules against the same typed expression evaluator and
 * membership evidence used by ordinary predicates. Unknown guards remain
 * conditional; false guards contribute nothing. This is a fresh bounded
 * rebuild for a fixed branch, not mutable global rule state. Stable support
 * identity includes the effect, lexical match and active assumptions, so
 * retracting one branch cannot erase independent supports.
 *
 * The caller supplies immutable admitted rules and a fixed read environment.
 * No rule may invoke a provider, create a World entity, or promote a default
 * to a hard requirement here. Positive catalog strata reuse this same grounder and
 * may extend only the top-level match collection; recursive creation is not supported.
 * @param rules - Admitted local rule IR.
 * @param env - Fixed provisional/committed read environment.
 * @param evaluator - Shared bounded expression evaluator.
 * @param assumptions - Active branch-local decision keys.
 * @param limits - Grounding work and output bounds.
 * @returns Complete expansion of known matches plus pending obligations, or a classified budget stop.
 */
export function expandLocalRules(
  rules: readonly LocalRule[],
  env: EvaluationEnvironment,
  evaluator: ExpressionEvaluator,
  assumptions: readonly string[] = [],
  limits?: RuleExpansionLimits,
): RuleExpansion {
  return new LocalRuleGrounder(limits).expand(rules, env, evaluator, assumptions);
}

/**
 * Shares work limits across bounded rebuilds. Supports and pending matches are
 * rebuilt locally for each branch. Only the accounting survives backtracking.
 */
export class LocalRuleGrounder {
  /** Snapshot of the attempt's trusted work limits. */
  private readonly limits: RuleExpansionLimits;
  /** Collection reads charged before evaluating membership. */
  private rules = 0;
  /** Known members charged before evaluating their guards. */
  private matches = 0;
  /** Materialized support records across successful and abandoned rebuilds. */
  private effects = 0;
  /** Conservative scan cap includes discarded branches and overlapping positive joins. */
  private readonly maxRelationVisits: number;
  private relationVisits = 0;

  /** @param limits - Positive safe-integer caps for this attempt, in units of operations. */
  public constructor(limits: RuleExpansionLimits = { maxRules: 1000, maxMatches: 10000, maxEffects: 20000 }) {
    for (const cap of [limits.maxRules, limits.maxMatches, limits.maxEffects]) {
      if (!Number.isSafeInteger(cap) || cap < 1) throw new RangeError("Invalid rule budget");
    }
    this.maxRelationVisits = limits.maxRelationVisits ?? 100000;
    if (!Number.isSafeInteger(this.maxRelationVisits) || this.maxRelationVisits < 0)
      throw new RangeError("Invalid relation join budget");
    this.limits = { ...limits };
  }

  /** @returns Snapshot of cumulative charges, with no support or match data. */
  public stats(): RuleWork {
    return { rules: this.rules, matches: this.matches, effects: this.effects, relationVisits: this.relationVisits };
  }

  /**
   * Reserve a full bounded join before reading either input into new storage.
   * @param visits - Number of incumbent members and grounded edge antecedents.
   * @returns False when the scan would exceed the attempt budget; never returns partial membership.
   */
  public chargeRelationVisits(visits: number): boolean {
    if (!Number.isSafeInteger(visits) || visits < 0 || visits > this.maxRelationVisits - this.relationVisits) return false;
    this.relationVisits += visits;
    return true;
  }

  /**
   * @param rules - Admitted local rule IR, immutable throughout this rebuild.
   * @param env - Fixed provisional and committed evidence for one branch.
   * @param evaluator - Expression evaluator with its own cumulative term budget.
   * @param assumptions - Stable keys of the active provisional decisions.
   * @param match - Optional positive collection projection prepared for exactly one rule and owner.
   * @returns Known supports and pending obligations, or a budget result without a partial expansion.
   */
  public expand(
    rules: readonly LocalRule[],
    env: EvaluationEnvironment,
    evaluator: ExpressionEvaluator,
    assumptions: readonly string[] = [],
    match?: PositiveRuleMatch,
  ): RuleExpansion {
    if (match !== undefined && rules.length !== 1) throw new RangeError("A projected match is for one scoped rule");
    const matchEnv = match === undefined ? env : { ...env, members: () => match.membership };
    const initialMatches = this.matches;
    const budgetStop = (): RuleExpansion => ({ kind: "Unresolved", reason: "RuleBudget", matches: this.matches - initialMatches });
    // Decline an oversized rebuild before sorting its rules. A truncated
    // derivation cannot serve as evidence that all hard effects were checked.
    if (rules.length > this.limits.maxRules - this.rules || assumptions.length > 128) return budgetStop();
    const active = Object.freeze([...new Set(assumptions)].sort());
    const ordered = [...rules].sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
    if (new Set(ordered.map(rule => rule.id)).size !== ordered.length) throw new RangeError("Duplicate rule identity");
    const supports: RuleSupport[] = [];
    const pending: PendingRule[] = [];
    for (const rule of ordered) {
      this.rules++;
      const value = evaluator.evaluate(rule.collection, matchEnv);
      if (value.kind !== "known" || typeof value.value !== "object" || !("members" in value.value)) {
        pending.push(Object.freeze({ rule: rule.id, reason: "UnknownMembership" }));
        continue;
      }
      const collection = value.value;
      if (!collection.complete) pending.push(Object.freeze({ rule: rule.id, reason: "IncompleteMembership" }));
      if (collection.members.length > this.limits.maxMatches - this.matches) return budgetStop();
      const effects = [...rule.derive].sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
      if (new Set(effects.map(effect => effect.id)).size !== effects.length) throw new RangeError("Duplicate rule effect");
      for (const member of collection.members) {
        this.matches++;
        const lexical = new Map([[rule.binding, member]]);
        if (rule.guard !== undefined) {
          const guard = evaluator.evaluateBound(rule.guard, env, lexical);
          if (guard.kind !== "known" || typeof guard.value !== "boolean") {
            pending.push(Object.freeze({ rule: rule.id, member, reason: "UnknownGuard" }));
            continue;
          }
          if (!guard.value) continue;
        }
        // Check capacity before materializing any part of a match's effects.
        // Previously charged records stay charged even if this branch fails.
        if (effects.length > this.limits.maxEffects - this.effects) return budgetStop();
        this.effects += effects.length;
        const bindings = Object.freeze({ [rule.binding]: member });
        for (const constraint of effects) {
          const key = canonicalJson([rule.id, constraint.id, bindings, active]);
          const antecedents = match?.antecedents.get(member);
          supports.push(Object.freeze({ key, rule: rule.id, effect: constraint.id, bindings, assumptions: active, constraint,
            ...(antecedents === undefined ? {} : { antecedents }) }));
        }
      }
    }
    return Object.freeze({
      kind: "Expanded", supports: Object.freeze(supports), pending: Object.freeze(pending), matches: this.matches - initialMatches,
    });
  }
}
