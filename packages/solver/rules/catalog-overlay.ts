import { canonicalJson, parseSymbol } from "@scenurgy/contracts";
import type {
  Catalog,
  Constraint,
  DurableId,
  GenerationIR,
  LocalRule,
  RuleOverride,
} from "@scenurgy/contracts";
import type { Assignment } from "../evaluation/domain";
import type { RuleSupport } from "./rules";
import { RelationRuleProgram } from "./relation-program";
import type { CatalogRelationTrigger } from "./relation-program";
import { ProgramRoleBinder } from "./program-roles";
import { selectPredicateDefault } from "./predicate-default";
import type { CatalogDefaultAssumption, SelectedDefault } from "./predicate-default";
import type { ProgramRole } from "./program-roles";
import { coveredConstructiveRules, constructiveDefaults } from "./constructive-goals";
import type { ExpandedConstructiveGoals, ConstructiveDefault } from "./constructive-goals";

/** Verified at this World revision for exactly one directed collection match in the catalog lock. */
interface RetainedDefault {
  readonly rule: string;
  readonly effect: string;
  readonly owner: DurableId;
  readonly member: DurableId;
  /** Hard predicate in the registered program's formal and lexical namespaces. */
  readonly replacement: Constraint;
}

/** Trusted programs selected from the active setting at the exact loaded lock. */
export interface CatalogRuleProjection {
  /** Catalog that supplied these compiled programs. */
  readonly catalog: string;
  /** Whether the host completed preparation of the scoped programs. */
  readonly complete: boolean;
  /** Qualified rule IDs and immutable expression programs grounded by the normal rule engine. */
  readonly programs: readonly LocalRule[];
  /** Exact verified constructive closure whose added obligations are present in this logical session. */
  readonly constructive?: ExpandedConstructiveGoals;
  /** Optional declared role schema of the admitted pack IR. Each referenced formal ranges over typed identities in the current request assignment. */
  readonly programRoles?: readonly ProgramRole[];
  /** Opt in to trial and proven defeat of one registered predicate default in the bounded assignment scope. */
  readonly defaultAssumption?: CatalogDefaultAssumption;
  /** Committed exceptions supplied by an independently verified authority projection. */
  readonly retainedDefaults?: readonly RetainedDefault[];
  /** Selected hard effects whose directed entity pairs may activate later positive rule matches. */
  readonly relationTriggers?: readonly CatalogRelationTrigger[];
}

/** One effective predicate with provenance for any scoped replacement. */
export interface EffectiveRuleSupport {
  /** Original or replacement predicate for this lexical match. */
  readonly constraint: Constraint;
  /** Independent replacement source IDs, empty for the original effect. */
  readonly sources: readonly string[];
  /** A retained replacement is expressed in its original registered scope. */
  readonly programScope?: true;
}

/** Prepared replacement index. Candidates hold no mutable state across branches. */
interface IndexedOverride {
  /** Scoped directive as admitted by the common gateway. */ readonly directive: RuleOverride;
  /** Semantic equality fingerprint omitting the independent source ID. */ readonly predicate: string;
}

/** @param rule - Qualified catalog rule. @param effect - Stable local effect ID. @returns Unambiguous scoped lookup. */
function effectKey(rule: string, effect: string): string {
  return rule + "\0" + effect;
}

/**
 * Compile the immutable sources once, then apply scope exceptions to the
 * actual matched entity inside each complete branch. A failed branch cannot
 * mutate a registered rule or carry its suppressed effects into another.
 */
export class ScopedCatalogOverlay {
  /** Validated detached catalog programs. Request-local names have an independent namespace. */
  public readonly rules: readonly LocalRule[];
  /** The solver cannot claim a complete result with a missing rule projection. */
  public readonly complete: boolean;
  /** Optional prevalidated positive relation program; no persistent per-branch state. */
  public readonly relations: RelationRuleProgram | undefined;
  /** Optional binder for pack-local role names; request overlays always use request names. */
  public readonly programRoles: ProgramRoleBinder | undefined;
  /** Validated default; unrelated defaults retain their original unresolved policy. */
  public readonly defaultAssumption: SelectedDefault | undefined;
  /** Only defaults originating in the exact covered closure may join assumption search. */
  public readonly goalDefaults: readonly ConstructiveDefault[];
  private readonly binders = new Map<string, string>();
  private readonly retained = new Map<string, Constraint>();
  private readonly collectionOwners = new Map<string, string>();
  private readonly overrides = new Map<string, IndexedOverride[]>();
  /** Cumulative comparisons, including branches that were later rejected. */
  private comparisons = 0;

  /**
   * @param ir - Already admitted request containing scoped override directives.
   * @param catalog - Pinned immutable metadata used to validate executable rule data.
   * @param projection - Bounded trusted projection for the same lock and setting.
   * @param maxComparisons - Hard budget for scoped replacement checks across the session.
   * @param maxProgramRoleVisits - Cumulative bound on abstract role matching and instantiation.
   */
  public constructor(
    ir: GenerationIR,
    catalog: Catalog,
    projection: CatalogRuleProjection | undefined,
    private readonly maxComparisons: number,
    maxProgramRoleVisits: number,
  ) {
    if (!Number.isSafeInteger(maxComparisons) || maxComparisons < 0)
      throw new RangeError("Invalid override budget");
    const registered = projection?.programs ?? [];
    if (projection !== undefined && projection.catalog !== catalog.lock)
      throw new RangeError("Catalog rule projection lock mismatch");
    if (registered.length > 1024) throw new RangeError("Catalog rule projection exceeds budget");
    const known = new Set<string>();
    for (const program of registered) {
      const qualified = parseSymbol(program.id, "/catalogRules/id");
      if (this.binders.has(qualified)) throw new RangeError("Duplicate catalog rule program");
      const definition = catalog.resolve(qualified, "rule", ir.context, "/catalogRules/id");
      const effects = new Map(definition.effects?.map((effect) => [effect.id, effect]));
      if (effects.size !== program.derive.length)
        throw new RangeError("Incomplete catalog rule definition");
      for (const effect of program.derive) {
        const schema = effects.get(effect.id);
        const strength = schema?.strength === "invariant" ? "hard" : schema?.strength;
        const key = effectKey(qualified, effect.id);
        // A pinned program must account for exact effect identities and
        // strengths. This includes the invariant effects that stay active.
        if (strength !== effect.strength || known.has(key))
          throw new RangeError("Catalog rule effect mismatch");
        known.add(key);
      }
      this.binders.set(qualified, program.binding);
      if (program.collection.ownerKind === "role")
        this.collectionOwners.set(qualified, program.collection.owner);
    }
    const retained = projection?.retainedDefaults ?? [];
    if (retained.length > 1024) throw RangeError("Unbounded retained replacements");
    for (const entry of retained) {
      const definition = catalog.resolve(entry.rule, "rule", ir.context, "/retainedDefaults");
      const effect = definition.effects?.find((e) => e.id === entry.effect);
      const key = canonicalJson([entry.rule, entry.effect, entry.owner, entry.member]);
      if (
        !this.collectionOwners.has(entry.rule) ||
        !effect?.replaceable ||
        effect.strength !== "default" ||
        entry.replacement.strength !== "hard" ||
        this.retained.has(key)
      )
        throw RangeError("Invalid retained replacement");
      this.retained.set(key, entry.replacement);
    }
    this.rules = structuredClone(registered);
    this.defaultAssumption = selectPredicateDefault(
      projection?.defaultAssumption,
      catalog,
      ir,
      this.rules,
    );
    this.programRoles =
      projection?.programRoles === undefined
        ? undefined
        : new ProgramRoleBinder(
            projection.programRoles,
            this.rules,
            catalog,
            ir,
            maxProgramRoleVisits,
          );
    const triggers = projection?.relationTriggers ?? [];
    this.relations =
      this.programRoles === undefined && triggers.length === 0
        ? undefined
        : new RelationRuleProgram(catalog, ir, this.rules, triggers, this.programRoles?.types);

    // Metadata discovers missing programs even when the director sent no
    // override. Dropping an unseen hard or invariant effect would be unsound.
    const constructive =
      projection?.constructive === undefined
        ? undefined
        : coveredConstructiveRules(projection.constructive, ir, catalog);
    if (constructive && [...constructive].some((id) => this.binders.has(id)))
      throw new RangeError("Duplicate constructive and ordinary catalog rule program");
    this.goalDefaults = projection?.constructive
      ? constructiveDefaults(projection.constructive)
      : [];
    // Coverage checks every registered effect, even if no demand fired. An
    // admitted exception for a dormant default is valid but must have no effect.
    if (ir.overrides.length && constructive)
      for (const id of constructive) {
        const definition = catalog.resolve(id, "rule", ir.context, "/catalogRules/constructive");
        for (const effect of definition.effects ?? []) {
          if (effect.strength === "default" && effect.replaceable)
            known.add(effectKey(id, effect.id));
        }
      }
    // The admitted IR already checked explicit replacement permission. If
    // a pack program is unavailable, its exception cannot produce evidence.
    let missingOverride = false;
    for (const directive of ir.overrides) {
      const key = effectKey(directive.rule, directive.effect);
      if (!known.has(key)) {
        missingOverride = true;
        continue;
      }
      const { strength, expression, tier, weight } = directive.replacement;
      const predicate = canonicalJson([strength, expression, tier ?? null, weight ?? null]);
      const entries = this.overrides.get(key) ?? [];
      entries.push({ directive, predicate });
      this.overrides.set(key, entries);
    }
    this.complete =
      !missingOverride &&
      (projection?.complete ?? true) &&
      catalog
        .rulesForScope(ir.context)
        .every((rule) => this.binders.has(rule.id) || constructive?.has(rule.id));
  }

  /** @returns Number of comparisons charged to this attempt. */
  public work(): number {
    return this.comparisons;
  }

  /** @param goal - Verified grounded default. @param assignment - Complete current identities.
   * @returns Matching authorized replacements, an empty list for the ordinary trial, or undefined
   * when checking aliases would exceed the shared exception budget. */
  public replacements(
    goal: ConstructiveDefault,
    assignment: Assignment,
  ): readonly Constraint[] | undefined {
    const entries = this.overrides.get(effectKey(goal.rule, goal.effect)) ?? [];
    if (entries.length > this.maxComparisons - this.comparisons) return undefined;
    this.comparisons += entries.length;
    const target = goal.target && assignment[goal.target];
    return entries
      .filter(
        ({ directive }) => target !== undefined && assignment[directive.selector.role] === target,
      )
      .map(({ directive }) => directive.replacement);
  }

  /**
   * Resolve exceptions against the effect's lexical target in this branch.
   * Aliased roles may match a single target. Identical predicates retain both
   * sources. Distinct replacements intersect as independent obligations.
   * @param support - Original support carrying the current lexical binding.
   * @param assignment - Complete branch-local role binding table.
   * @param formal - Current registered program bindings, distinct from request-local names.
   * @returns Original or effective predicates. Undefined indicates insufficient budget to ground exceptions.
   */
  public apply(
    support: RuleSupport,
    assignment: Assignment,
    formal: Assignment = assignment,
  ): readonly EffectiveRuleSupport[] | undefined {
    const entries = this.overrides.get(effectKey(support.rule, support.effect));
    const binder = this.binders.get(support.rule);
    if (!binder) throw new Error("Missing registered rule binder");
    const owner = this.collectionOwners.get(support.rule);
    const member = support.bindings[binder];
    if (member === undefined) throw new Error("Missing scoped rule match target");
    const durableOwner = owner && formal[owner];
    const checkedPair = durableOwner !== undefined && this.retained.size > 0;
    const cost = (entries?.length ?? 0) + Number(checkedPair);
    if (cost > this.maxComparisons - this.comparisons) return undefined;
    this.comparisons += cost;
    const retained = checkedPair
      ? this.retained.get(canonicalJson([support.rule, support.effect, durableOwner, member]))
      : undefined;
    if (!retained && !entries) return [{ constraint: support.constraint, sources: [] }];
    const effective = new Map<
      string,
      { readonly constraint: Constraint; readonly sources: string[] }
    >();
    for (const { directive, predicate } of entries ?? []) {
      if (assignment[directive.selector.role] !== member) continue;
      const existing = effective.get(predicate);
      if (existing === undefined)
        effective.set(predicate, { constraint: directive.replacement, sources: [directive.id] });
      else existing.sources.push(directive.id);
    }
    if (retained)
      return [
        ...effective.values(),
        { constraint: retained, sources: [retained.id], programScope: true },
      ];
    return effective.size === 0
      ? [{ constraint: support.constraint, sources: [] }]
      : [...effective.values()];
  }
}
