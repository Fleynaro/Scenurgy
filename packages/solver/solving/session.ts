import type { Catalog, GenerationIR } from "@scenurgy/contracts";
import { ExpressionEvaluator } from "../evaluation/evaluate";
import type {
  EvaluationEnvironment,
  OperationEvaluator,
  EvidenceValue,
} from "../evaluation/evaluate";
import { enumerateRoles } from "../roles/roles";
import type { RoleEvaluationHead, RoleReadView, RoleScope, RoleCandidates } from "../roles/roles";
import { LocalRuleGrounder } from "../rules/rules";
import type { RuleExpansionLimits } from "../rules/rules";
import { FiniteSearch } from "./search";
import type { PreferenceMeasurement } from "./objective";
import type { Check, FiniteConstraint, SearchLimits, SearchResult } from "./search";
import type { Assignment } from "../evaluation/domain";
import { lowerRoleRelation } from "../roles/role-relations";
import { observeLogical } from "./instrumentation";
import type { LogicalInstrumentation, LogicalPhase } from "./instrumentation";
import { makeRoleTieKey } from "./ties";
import { ScopedCatalogOverlay } from "../rules/catalog-overlay";
import type { CatalogRuleProjection } from "../rules/catalog-overlay";
import { evaluateRuleBranch } from "../rules/effective-rules";
import type { AppliedRuleEffect } from "../rules/effective-rules";

/** Detailed effects, when requested, belong to the exact selected finite assignment. */
export type LogicalResult =
  | Exclude<SearchResult, { kind: "Witness" }>
  | (Extract<SearchResult, { kind: "Witness" }> & {
      readonly ruleEffects?: readonly AppliedRuleEffect[];
    });

/** Host-owned logical read adapter. It must honor the captured view and grant. */
export interface LogicalReadPort {
  /** @param roles - Bound role identities. @param candidates - Scoped candidate records. @returns Fixed branch read environment. */
  environment(
    roles: Readonly<Record<string, string>>,
    candidates: RoleCandidates,
  ): EvaluationEnvironment;
  /** Trusted predicate implementations selected for the pinned catalog. */
  readonly operations: ReadonlyMap<string, OperationEvaluator>;
  /** Effect programs prepared by the host for this setting and lock. */
  readonly catalogRules?: CatalogRuleProjection;
}

/** Host controls for a single logical attempt. */
export interface LogicalSessionOptions {
  /** Retain confirmed ordinary rule effects for inspection of the returned witness. */
  readonly captureRuleEffects?: boolean;
  /** Cumulative binary propagation visits across all branches and slices. */
  readonly maxPropagationVisits?: number;
  /** Cumulative rule, match and support work across the effective rules of this attempt. */
  readonly ruleLimits?: RuleExpansionLimits;
  /** Cumulative grounded comparisons between matched effects and scoped overrides. */
  readonly maxOverrideChecks?: number;
  /** Cumulative formal type checks and binding tuples for registered pack programs. */
  readonly maxProgramRoleVisits?: number;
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
 * it must not read a live mutable renderer. Scoped hard replacement is applied
 * to actual grounded matches. Active default and local soft policy still require
 * the assumption and preference integration.
 */
export class LogicalSession {
  /** Session-owned continuation and cumulative work budgets. */
  private readonly search: FiniteSearch;
  /** Tracks semantics that still require catalog or default policy execution. */
  private readonly policyBlockers: readonly string[];
  /** Maps internal predicate and propagation proof IDs to admitted constraints. */
  private readonly sourceIds: ReadonlyMap<string, string>;
  /** Each invocation closes its own span before yielding the solver slot. */
  private readonly instrumentation: LogicalInstrumentation | undefined;
  /** Bound rule work across fresh branch rebuilds. */
  private readonly ruleGrounder: LocalRuleGrounder;
  /** Cumulative evaluated effects from failed branches as well as the selected branch. */
  private readonly overlayWork: { replaced: number };
  /** Session-local exception index and cumulative work accounting. */
  private readonly overlay: ScopedCatalogOverlay;
  /** The search retains its exact winning assignment. Discarded branches can be collected. */
  private readonly effects: WeakMap<Assignment, readonly AppliedRuleEffect[]> | undefined;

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
    head: RoleEvaluationHead,
    view: RoleReadView,
    catalog: Catalog,
    scopes: readonly RoleScope[],
    port: LogicalReadPort,
    limits?: SearchLimits,
    maxExpressionWork = 100000,
    options: LogicalSessionOptions = {},
  ) {
    this.instrumentation = options.instrumentation;
    this.effects = options.captureRuleEffects ? new WeakMap() : undefined;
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
        const overlay = new ScopedCatalogOverlay(
          ir,
          catalog,
          port.catalogRules,
          options.maxOverrideChecks ?? 20000,
          options.maxProgramRoleVisits ?? 100000,
        );
        const overlayWork = { replaced: 0 };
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
        const soft = ir.constraints.filter((c) => c.strength === "soft");
        const measured = overlay.rules.some((rule) =>
          rule.derive.some((c) => c.strength === "soft"),
        )
          ? new WeakMap<Assignment, readonly PreferenceMeasurement[]>()
          : undefined;
        if (
          ir.rules.length !== 0 ||
          overlay.rules.length !== 0 ||
          overlay.goalDefaults.length !== 0
        )
          constraints.push({
            id: "internal.ruleLocal",
            reads: all,
            check: (assignment) => {
              const effects: AppliedRuleEffect[] | undefined = this.effects && [];
              const scores: PreferenceMeasurement[] | undefined = measured && [];
              const result = evaluateRuleBranch(
                ir.rules,
                overlay,
                assignment,
                environment(assignment),
                evaluator,
                ruleGrounder,
                candidates,
                effects,
                scores,
              );
              if (scores && result.check.kind === "satisfied") {
                // Preserve the scorer's total input ceiling after combining local and root preferences.
                if (scores.length + soft.length > 10000)
                  return { kind: "unknown", reason: "PreferenceBudget" };
                measured?.set(assignment, scores);
              }
              if (effects && result.check.kind === "satisfied")
                this.effects?.set(assignment, effects);
              overlayWork.replaced += result.replaced;
              return result.check;
            },
          });
        const ranked = soft.length > 0 || measured !== undefined;
        const propagation =
          relations.length === 0
            ? undefined
            : { relations, maxVisits: options.maxPropagationVisits ?? 100000 };
        const search = new FiniteSearch(
          candidates.domains,
          constraints,
          limits,
          propagation,
          !ranked
            ? undefined
            : (assignment) => {
                const env = environment(assignment);
                const roots = soft.map((c) => {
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
                return [...roots, ...(measured?.get(assignment) ?? [])];
              },
          ranked ? makeRoleTieKey(ir) : undefined,
        );
        return {
          search,
          sourceIds,
          ruleGrounder,
          overlayWork,
          overlay,
          policyBlockers: Object.freeze([
            ...(overlay.complete ? [] : ["CatalogRuleProjectionIncomplete"]),
            ...(ir.constraints.filter((constraint) => constraint.strength === "default").length !==
            overlay.goalDefaults.length
              ? ["PolicyIntegrationPending"]
              : []),
          ]),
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
    this.overlayWork = prepared.overlayWork;
    this.overlay = prepared.overlay;
    this.policyBlockers = prepared.policyBlockers;
  }

  /**
   * Advance logical search without releasing an unmeasured or provisional witness.
   * @param transitions - Bounded DFS transitions for this invocation.
   * @param signal - Optional live attempt signal supplied by the scheduler.
   * @returns Logical outcome or a continuation status.
   */
  public step(transitions = 128, signal?: AbortSignal): LogicalResult {
    return this.observeSearch("solver.logical.slice", () => this.search.step(transitions, signal));
  }

  /**
   * Drop an active attempt when the scheduler retires it between slices.
   * @returns Cancellation or the already completed logical outcome.
   */
  public cancel(): LogicalResult {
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
  private observeSearch(phase: LogicalPhase, action: () => SearchResult): LogicalResult {
    return observeLogical(
      this.instrumentation,
      phase,
      (): LogicalResult => {
        const result = action();
        if (
          this.policyBlockers.length !== 0 &&
          result.kind !== "Running" &&
          result.kind !== "Cancelled"
        )
          return { kind: "Unresolved", reasons: this.policyBlockers, stats: result.stats };
        if (result.kind === "Refuted")
          return {
            ...result,
            constraints: Object.freeze(
              result.constraints.map((id) => this.sourceIds.get(id) ?? id),
            ),
          };
        if (this.effects && result.kind === "Witness")
          return { ...result, ruleEffects: this.effects.get(result.assignment) ?? [] };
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
            "scenurgy.solver.relation_join_visits": ruleWork.relationVisits,
            "scenurgy.solver.overridden_effects": this.overlayWork.replaced,
            "scenurgy.solver.program_role_visits": this.overlay.programRoles?.work() ?? 0,
            "scenurgy.solver.default_defeats":
              result.kind === "Witness" && result.defaultDefeat !== undefined ? 1 : 0,
            "scenurgy.solver.override_checks": this.overlay.work(),
          },
        };
      },
    );
  }
}
