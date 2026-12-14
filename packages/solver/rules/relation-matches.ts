import { canonicalJson } from "@scenurgy/contracts";
import type { LocalRule } from "@scenurgy/contracts";
import type { EvaluationEnvironment, ExpressionEvaluator } from "../evaluation/evaluate";
import type { RelationEndpoint, RelationRuleProgram } from "./relation-program";
import type {
  LocalRuleGrounder,
  PositiveRuleMatch,
  RelationAntecedent,
  RuleExpansion,
  RuleSupport,
} from "./rules";

/** Positive edge with the type actually guaranteed by admission, not a guessed exact classification. */
interface TypedAntecedent {
  readonly guaranteedType: string;
  readonly cause: RelationAntecedent;
}

/**
 * Branch-local projection of *required* relations onto positive rule matches.
 * This index is neither World evidence nor an evaluator for the published
 * operator. A check on the relation itself, guards, nested quantifiers, defaults
 * and geometry still go through the original pinned read environment.
 */
export class RuleRelationBranch {
  /** Only the contents of one (directed relation, exact owner ID) bucket may ever enter a match. */
  private readonly rows = new Map<string, Map<string, TypedAntecedent[]>>();

  /**
   * @param program - Immutable and pre-stratified, shared across branches.
   * @param env - Snapshot and role bindings of this complete assignment only.
   * @param evaluator - Attempt-wide typed evaluator; property reads and guards never see inferred membership.
   * @param grounder - Attempt-wide account of rule, match, output and join work.
   */
  public constructor(
    private readonly program: RelationRuleProgram,
    private readonly env: EvaluationEnvironment,
    private readonly evaluator: ExpressionEvaluator,
    private readonly grounder: LocalRuleGrounder,
  ) {}

  /**
   * @param rule - One already admitted program at its scheduled stratum.
   * @param origin - Only catalog programs explicitly whitelisted at this lock may publish.
   * @param env - Pack formals for this tuple, or the original request environment.
   * @returns Grounded obligations and provenance for this positive match, or a classified budget stop.
   */
  public expand(rule: LocalRule, origin: "catalog" | "request", env = this.env): RuleExpansion {
    const { collection } = rule;
    const owner =
      collection.ownerKind === "role" && Object.hasOwn(env.roles, collection.owner)
        ? env.roles[collection.owner]
        : undefined;
    const bucket = owner === undefined ? undefined : this.rows.get(collection.via)?.get(owner);
    let match: PositiveRuleMatch | undefined;
    if (owner !== undefined && bucket !== undefined) {
      const base = this.env.members(owner, collection.via, collection.type);
      // Charge every input before allocation, including duplicates and records
      // whose declared type is insufficient. A tiny output must not hide a large scan.
      if (!this.grounder.chargeRelationVisits(base.members.length + bucket.length))
        return { kind: "Unresolved", reason: "RelationJoinBudget", matches: 0 };
      const members = new Set(base.members);
      const typed = new Map<string, RelationAntecedent[]>();
      const typeChecks = new Map<string, boolean>();
      for (const { guaranteedType, cause } of bucket) {
        // Group all independent supports, including broad ones. Once any one
        // establishes this member's type (or the base does), they all activate
        // the same exact edge. No quadratic duplicate searches or transitive flattening.
        const sources = typed.get(cause.member) ?? [];
        sources.push(cause);
        typed.set(cause.member, sources);
        if (!members.has(cause.member)) {
          // All edges with the same admitted type share this exact subtype query.
          const compatible =
            typeChecks.get(guaranteedType) ??
            this.program.catalog.isSubtype(guaranteedType, collection.type);
          typeChecks.set(guaranteedType, compatible);
          if (compatible) members.add(cause.member);
        }
      }
      if (!this.grounder.chargeRelationVisits(typed.size))
        return { kind: "Unresolved", reason: "RelationJoinBudget", matches: 0 };
      let complete = base.complete;
      for (const [member, sources] of typed) {
        if (members.has(member)) Object.freeze(sources);
        else {
          // An entity may have multiple types. A broad type is not evidence
          // against a narrower type or unrelated trait; missing type proof leaves
          // closure unknown rather than admitting this member or proving absence.
          typed.delete(member);
          complete = false;
        }
      }
      match = {
        membership: { members: [...members], complete },
        antecedents: typed,
      };
    }
    // The separate match parameter is deliberate: derived rows must never leak
    // into a guard, a negative predicate or a purported physical evidence check.
    const expansion = this.grounder.expand(
      [rule],
      env,
      this.evaluator,
      env === this.env ? [] : [canonicalJson(env.roles)],
      match,
    );
    if (origin !== "catalog" || expansion.kind !== "Expanded") return expansion;
    for (const support of expansion.supports) {
      const output = this.program.publication(support.rule, support.effect);
      if (output === undefined) continue;
      const from = this.identity(output.owner, support, env);
      const to = this.identity(output.member, support, env);
      // The compiler checked both lexical scopes, and the grounder ran on a
      // complete assignment. Do not invent an identity on a malformed host call.
      if (from === undefined || to === undefined)
        throw new Error("Missing grounded relation endpoint in complete branch");
      const owners = this.rows.get(output.relation) ?? new Map<string, TypedAntecedent[]>();
      const rows = owners.get(from) ?? [];
      rows.push({
        guaranteedType: output.memberType,
        cause: Object.freeze({
          relation: output.relation,
          owner: from,
          member: to,
          roles: this.env.roles,
          support,
        }),
      });
      owners.set(from, rows);
      this.rows.set(output.relation, owners);
    }
    return expansion;
  }

  /**
   * @param ref - Bare, statically validated role or lexical member.
   * @param support - Current immutable grounded effect.
   * @param env - Source tuple for the current pack invocation.
   * @returns Exact identity without traversing an ambient parent/owner hierarchy.
   */
  private identity(
    ref: RelationEndpoint,
    support: RuleSupport,
    env: EvaluationEnvironment,
  ): string | undefined {
    return ref.kind === "role" ? env.roles[ref.ref] : support.bindings[ref.binding];
  }
}
