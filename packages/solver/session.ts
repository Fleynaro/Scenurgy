import type { Catalog, GenerationIR } from "@scenurgy/contracts";
import type { WorldHead, WorldView } from "@scenurgy/world";
import { ExpressionEvaluator } from "./evaluate";
import type { EvaluationEnvironment, OperationEvaluator, EvidenceValue } from "./evaluate";
import { enumerateRoles } from "./roles";
import type { RoleScope, RoleCandidates } from "./roles";
import { LocalRuleGrounder } from "./rules";
import type { RuleExpansionLimits } from "./rules";
import { FiniteSearch } from "./search";
import type { Check, FiniteConstraint, SearchLimits, SearchResult } from "./search";
import type { Assignment } from "./domain";
import { lowerRoleRelation } from "./role-relations";
import { observeLogical } from "./instrumentation";
import type { LogicalInstrumentation, LogicalPhase } from "./instrumentation";
import { makeRoleTieKey } from "./ties";

/** Host-owned logical read adapter. It must honor the captured view and grant. */
export interface LogicalReadPort {
  /** @param roles - Bound role identities. @param candidates - Scoped candidate records. @returns Fixed branch read environment. */
  environment(
    roles: Readonly<Record<string, string>>,
    candidates: RoleCandidates,
  ): EvaluationEnvironment;
  /** Trusted predicate implementations selected for the pinned catalog. */
  readonly operations: ReadonlyMap<string, OperationEvaluator>;
}

/** Host controls for a single logical attempt. */
export interface LogicalSessionOptions {
  /** Cumulative binary propagation visits across all branches and slices. */
  readonly maxPropagationVisits?: number;
  /** Cumulative rule, match and support work across the effective rules of this attempt. */
  readonly ruleLimits?: RuleExpansionLimits;
  /** Optional OpenTelemetry adapter, independent of the logical result. */
  readonly instrumentation?: LogicalInstrumentation;
}

/** @param value - Typed predicate result. @returns Sound finite check. */
function check(value: EvidenceValue): Check {
  if (value.kind !== "known" || typeof value.value !== "boolean")
    return { kind: "unknown", reason: "PredicateEvidenceMissing" };
  return value.value ? { kind: "satisfied" } : { kind: "refuted", reason: "PredicateFalse" };
}

/**
 * A first end-to-end logical feasibility session consuming actual admitted IR.
 * No World mutation, spatial evidence or provider realization occurs here.
 * All evaluations share a cumulative expression budget across backtracking.
 * The read port is trusted and must provide stable branch-local evidence;
 * it must not read a live mutable renderer. Default policy, local soft rules and catalog
 * overrides are explicitly pending, not silently promoted to hard facts.
 */
export class LogicalSession {
  /** Session-owned continuation and cumulative work budgets. */
  private readonly search: FiniteSearch;
  /** Tracks semantics that still require catalog or default policy execution. */
  private readonly policyPending: boolean;
  /** Maps internal predicate and propagation proof IDs to admitted constraints. */
  private readonly sourceIds: ReadonlyMap<string, string>;
  /** Each invocation closes its own span before yielding the solver slot. */
  private readonly instrumentation: LogicalInstrumentation | undefined;
  /** Bound rule work across fresh branch rebuilds. */
  private readonly ruleGrounder: LocalRuleGrounder;

  /**
   * @param ir - Immutable admitted command. @param head - Captured exact head.
   * @param view - Matching read view. @param catalog - Pinned catalog.
   * @param scopes - Trusted candidate grants. @param port - Scoped read/evaluation port.
   * @param limits - Cumulative finite search limits.
   * @param maxExpressionWork - Cumulative AST work cap.
   * @param options - Host instrumentation and cumulative propagation limits.
   */
  public constructor(
    ir: GenerationIR,
    head: WorldHead,
    view: WorldView,
    catalog: Catalog,
    scopes: readonly RoleScope[],
    port: LogicalReadPort,
    limits?: SearchLimits,
    maxExpressionWork = 100000,
    options: LogicalSessionOptions = {},
  ) {
    this.instrumentation = options.instrumentation;
    this.policyPending =
      ir.overrides.length !== 0 ||
      ir.constraints.some((c) => c.strength === "default") ||
      ir.rules.some((r) => r.derive.some((c) => c.strength !== "hard"));
    const prepared = observeLogical(
      this.instrumentation,
      "solver.logical.prepare",
      () => {
        const candidates = enumerateRoles(ir, head, view, catalog, scopes);
        // The proof compiler and the expression evaluator must see the same
        // operation implementations for the entire resumable attempt.
        const operations = new Map(port.operations);
        const hard = ir.constraints.filter((c) => c.strength === "hard");
        const relations = hard.flatMap((constraint, index) => {
          const relation = lowerRoleRelation(constraint, "hard." + String(index), operations);
          return relation === undefined ? [] : [relation];
        });
        const evaluator = new ExpressionEvaluator(operations, maxExpressionWork);
        const ruleGrounder = new LocalRuleGrounder(options.ruleLimits);
        const all = ir.entities.map((r) => r.id);
        const environment = (assignment: Assignment): EvaluationEnvironment => {
          const roles: Record<string, string> = Object.fromEntries(
            Object.entries(assignment).map(([key, value]) => {
              if (typeof value !== "string") throw new Error("Non-identity role choice");
              return [key, value];
            }),
          );
          const bound = Object.freeze(roles);
          const reads = port.environment(bound, candidates);
          // The read adapter can supply evidence about a bound entity. The
          // assignment and admitted shapes remain authoritative solver inputs.
          return {
            roles: bound,
            shapes: ir.shapes,
            read: (entity, path) => reads.read(entity, path),
            members: (owner, via, type) => reads.members(owner, via, type),
          };
        };
        const sourceIds = new Map(hard.map((c, index) => ["hard." + String(index), c.id]));
        const constraints: FiniteConstraint[] = hard.map((c, index) => {
          // A property/membership adapter may depend on other proposed entities.
          // Until the adapter declares a verified full read set, conservatively
          // defer every predicate to the complete role assignment.
          return {
            id: "hard." + String(index),
            reads: all,
            check: (assignment) => check(evaluator.evaluate(c.expression, environment(assignment))),
          };
        });
        // Named genesis cannot produce two different IDs for the same subject.
        // Existing aliases may intentionally refer to the same durable identity.
        constraints.push({
          id: "internal.roleIdentity",
          reads: all,
          check: (assignment) => {
            const subjects = new Map<string, string>();
            for (const value of Object.values(assignment)) {
              if (typeof value !== "string") return { kind: "refuted", reason: "InvalidIdentity" };
              const candidate = candidates.records.get(value);
              if (candidate === undefined) return { kind: "refuted", reason: "MissingCandidate" };
              if (candidate.subject === undefined) continue;
              const key = candidate.subject.continuity + "\0" + candidate.subject.subject;
              const previous = subjects.get(key);
              if (previous !== undefined && previous !== value)
                return { kind: "refuted", reason: "SubjectIdentityConflict" };
              subjects.set(key, value);
            }
            return { kind: "satisfied" };
          },
        });
        if (ir.rules.length !== 0)
          constraints.push({
            id: "internal.ruleLocal",
            reads: all,
            check: (assignment) => {
              const env = environment(assignment);
              const expansion = ruleGrounder.expand(ir.rules, env, evaluator);
              if (expansion.kind !== "Expanded") return { kind: "unknown", reason: expansion.reason };
              let undecided = expansion.pending.length !== 0;
              for (const support of expansion.supports) {
                if (support.constraint.strength !== "hard") continue;
                const verdict = check(
                  evaluator.evaluateBound(
                    support.constraint.expression,
                    env,
                    new Map(Object.entries(support.bindings)),
                  ),
                );
                if (verdict.kind === "refuted") {
                  // An effect ID is scoped to its rule. Preserve both so a
                  // refutation can be traced to its authored source.
                  return { ...verdict, source: support.rule + "/" + support.effect };
                }
                if (verdict.kind === "unknown") undecided = true;
              }
              return undecided
                ? { kind: "unknown", reason: "ConditionalRule" }
                : { kind: "satisfied" };
            },
          });
        const soft = ir.constraints.filter((c) => c.strength === "soft");
        const propagation =
          relations.length === 0
            ? undefined
            : { relations, maxVisits: options.maxPropagationVisits ?? 100000 };
        const search = new FiniteSearch(
          candidates.domains,
          constraints,
          limits,
          propagation,
          soft.length === 0
            ? undefined
            : (assignment) => {
                const env = environment(assignment);
                return soft.map((c) => {
                  const value = evaluator.evaluate(c.expression, env);
                  // Admission requires these fields for soft constraints.
                  if (c.tier === undefined || c.weight === undefined)
                    throw new Error("Missing admitted preference metadata");
                  return {
                    id: c.id,
                    tier: c.tier,
                    weight: c.weight,
                    ...(value.kind === "known" && typeof value.value === "boolean"
                      ? { satisfaction: value.value ? 1 : 0 }
                      : {}),
                  };
                });
              },
          soft.length === 0 ? undefined : makeRoleTieKey(ir),
        );
        return {
          search,
          sourceIds,
          ruleGrounder,
          roleCount: candidates.domains.length,
          candidateCount: candidates.records.size,
          freshCount: candidates.fresh.size,
          relationCount: relations.length,
        };
      },
      (result) => ({
        reason: "Prepared",
        attributes: {
          "scenurgy.solver.roles": result.roleCount,
          "scenurgy.solver.candidates": result.candidateCount,
          "scenurgy.solver.fresh_identities": result.freshCount,
          "scenurgy.solver.identity_relations": result.relationCount,
        },
      }),
    );
    this.search = prepared.search;
    this.sourceIds = prepared.sourceIds;
    this.ruleGrounder = prepared.ruleGrounder;
  }

  /**
   * Advance logical search without releasing an unmeasured or provisional witness.
   * @param transitions - Bounded DFS transitions for this invocation.
   * @param signal - Optional live attempt signal supplied by the scheduler.
   * @returns Logical outcome or a continuation status.
   */
  public step(transitions = 128, signal?: AbortSignal): SearchResult {
    return this.observeSearch("solver.logical.slice", () => this.search.step(transitions, signal));
  }

  /**
   * Drop an active attempt when the scheduler retires it between slices.
   * @returns Cancellation or the already completed logical outcome.
   */
  public cancel(): SearchResult {
    return this.observeSearch("solver.logical.cancel", () => this.search.cancel());
  }

  /**
   * Apply the same evidence and provenance policy to every search exit.
   * A catalog override may change mandatory effects, so a candidate or proof
   * from an attempt with unresolved policy must remain unresolved.
   *
   * @param phase - Stable telemetry operation for the scheduler action.
   * @param action - Search action, invoked once with the retained continuation.
   * @returns Classified logical outcome with source IDs restored.
   */
  private observeSearch(phase: LogicalPhase, action: () => SearchResult): SearchResult {
    return observeLogical(
      this.instrumentation,
      phase,
      (): SearchResult => {
        const result = action();
        if (this.policyPending && result.kind !== "Running" && result.kind !== "Cancelled")
          return { kind: "Unresolved", reasons: ["PolicyIntegrationPending"], stats: result.stats };
        if (result.kind === "Refuted")
          return {
            ...result,
            constraints: Object.freeze(
              result.constraints.map((id) => this.sourceIds.get(id) ?? id),
            ),
          };
        return result;
      },
      (result) => {
        const ruleWork = this.ruleGrounder.stats();
        return {
          reason: result.kind,
          attributes: {
            "scenurgy.solver.nodes": result.stats.nodes,
            "scenurgy.solver.checks": result.stats.checks,
            "scenurgy.solver.propagation_visits": result.stats.propagationVisits,
            "scenurgy.solver.rule_visits": ruleWork.rules,
            "scenurgy.solver.rule_matches": ruleWork.matches,
            "scenurgy.solver.rule_effects": ruleWork.effects,
          },
        };
      },
    );
  }
}
