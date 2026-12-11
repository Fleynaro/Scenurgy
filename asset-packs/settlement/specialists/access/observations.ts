import { canonicalJson } from "@scenurgy/contracts";
import type {
  Catalog,
  CatalogScope,
  DurableId,
  GenerationIR,
  LocalId,
  LocalRule,
  WorldSeed,
} from "@scenurgy/contracts";
import { accessPolicyIds } from "../../semantics/access-vocabulary";
import { accessPrograms } from "../../semantics/access";
import { expandLocalRules, ExpressionEvaluator, known, unknown } from "@scenurgy/solver";
import type {
  CatalogRuleProjection,
  EvaluationEnvironment,
  OperationEvaluator,
} from "@scenurgy/solver";

export interface AccessRoles {
  /** Request identity of the area that owns the requested passage, independent of its spelling. */
  readonly area: LocalId;
  readonly passage: LocalId;
  /** Optional mandatory design constrains candidate discovery and subsequent logical binding. */
  readonly design?: string;
  /** Requested subtype when the author narrows the functional interface. */
  readonly passageType?: string;
}

/** A host read token, issued from one captured World and measured spatial envelope. */
export interface AccessContext {
  readonly world: DurableId;
  readonly timeline: DurableId;
  readonly revision: number;
  readonly seed: WorldSeed;
  readonly catalog: string;
  readonly setting: CatalogScope["setting"];
  readonly continuity: DurableId;
  readonly scope: GenerationIR["scope"];
  /** Undefined means an incomplete survey, not dry land. */
  readonly overlapsWater: boolean | undefined;
}

export interface AccessSemantics {
  readonly programs: CatalogRuleProjection;
  readonly requiredOperations: readonly string[];
  readonly effects: readonly string[];
}

/** Recognize the supported role *signature*, not a scenario name or a fixed provider.
 * @param ir - Already admitted request. @param metadata - Pinned semantic subtype graph.
 * @returns Two caller-owned role IDs, or undefined for unsupported intent.
 * Identity/reuse policy is handled separately by the bounded frame inventory. */
export function accessRoles(ir: GenerationIR, metadata: Catalog): AccessRoles | undefined {
  if (
    ir.entities.length !== 2 ||
    ir.rules.length ||
    ir.overrides.length ||
    ir.commit.allowPartial ||
    ir.commit.groups?.length ||
    ir.entities.some(
      (r) => r.subject !== undefined || (r.type === accessPolicyIds.area && r.design !== undefined),
    )
  )
    return undefined;
  const area = ir.entities.find((r) => r.type === accessPolicyIds.area)?.id;
  const passage = ir.entities.find((r) => metadata.isSubtype(r.type, accessPolicyIds.passage));
  return area && passage
    ? {
        area,
        passage: passage.id,
        passageType: passage.type,
        ...(passage.design && { design: passage.design }),
      }
    : undefined;
}

/** Build the directed, provisional membership for exactly this match and context, never
 * globally enumerate neighbouring areas with the same type or setting.
 * @param roles - Caller role labels.
 * @param bound - Branch-local durable role identities.
 * @param complete - Whether the trusted host captured this relation scope completely.
 * @returns Solver read environment over the authorized provisional edge only. */
export function accessEnvironment(
  roles: AccessRoles,
  bound: Readonly<Record<string, string>>,
  complete: boolean,
  retainedMembers: readonly DurableId[] = [],
): EvaluationEnvironment {
  const owner = bound[roles.area],
    member = bound[roles.passage];
  return {
    roles: bound,
    shapes: {},
    read: () => unknown("UnscopedAccessProperty"),
    members: (id, via, type) =>
      complete &&
      owner !== undefined &&
      member !== undefined &&
      id === owner &&
      via === accessPolicyIds.member &&
      type === accessPolicyIds.passage
        ? { members: [...new Set([...retainedMembers, member])].sort(), complete: true }
        : { members: [], complete: false },
  };
}

/** Expand real catalog rules against a logical demand before preparing any physical offers.
 * @param context - Complete observed branch context for this one bounding envelope.
 * @param roles - Canonical request roles. Their names do not select a rule or provider.
 * @param owner - Authorized area identity.
 * @param demand - Provisional passage identity, not a World entity or provider selection.
 * @returns Programs to check again in LogicalSession, and the independently derived operations.
 * Unknown membership/measurement is not a reachable dry branch. */
export function inferAccess(
  context: AccessContext,
  roles: AccessRoles,
  owner: DurableId,
  demand: DurableId,
): AccessSemantics | undefined {
  if (context.setting !== accessPolicyIds.setting || context.overlapsWater === undefined)
    return undefined;
  const programs: readonly LocalRule[] = accessPrograms(roles.area);
  const guard: OperationEvaluator = ([x]) =>
    x?.kind === "known" && x.value === demand && context.overlapsWater !== undefined
      ? known(context.overlapsWater)
      : unknown("UnscopedAccessGuard");
  const bound = Object.freeze({ [roles.area]: owner, [roles.passage]: demand });
  const expansion = expandLocalRules(
    programs,
    accessEnvironment(roles, bound, true),
    new ExpressionEvaluator(new Map([[accessPolicyIds.overWater, guard]]), 160),
    [canonicalJson(context)],
    { maxRules: 8, maxMatches: 16, maxEffects: 16 },
  );
  if (expansion.kind !== "Expanded" || expansion.pending.length || !expansion.supports.length)
    return undefined;
  const operations = new Set<string>();
  for (const { constraint } of expansion.supports) {
    if (constraint.strength !== "hard" || constraint.expression.kind !== "call") return undefined;
    operations.add(constraint.expression.op);
  }
  return {
    programs: { catalog: context.catalog, complete: true, programs },
    requiredOperations: Object.freeze([...operations].sort()),
    effects: Object.freeze(expansion.supports.map((s) => s.rule + "/" + s.effect).sort()),
  };
}
