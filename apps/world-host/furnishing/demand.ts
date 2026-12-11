import { canonicalJson, parseDurableId, parseLocalId, parseSymbol } from "@scenurgy/contracts";
import type {
  Catalog,
  Constraint,
  RuleOverride,
  DurableId,
  GenerationIR,
  LocalId,
  QualifiedSymbol,
  Term,
} from "@scenurgy/contracts";
import { floorPolicy as p } from "@scenurgy/interior-pack";
import { capacity, floorContext, roomScope } from "./catalog";

/** One fresh object, its selected operation and explicit material/shape constraints. */
export interface Furnishing {
  readonly role: LocalId;
  readonly owner: DurableId;
  readonly type: QualifiedSymbol;
  readonly provider: QualifiedSymbol;
  readonly params: Readonly<Record<string, string>>;
  /** A member may have one assigned station. Absence means unassigned, never nearest. */
  readonly station?: LocalId;
  readonly reversed: boolean;
  /** Mandatory root excluding the customary orientation for this exact pair. Absent on cold physical readback. */
  readonly hardAway?: Constraint;
}

/** @param value - Admitted expression. @returns Bare entity role only, excluding projected properties. */
function ref(value: Term | undefined) {
  return value?.kind === "role" && !value.path.length ? value.ref : undefined;
}

/** @param ir - Admitted public data. @param metadata - The exact verified provider catalog.
 * @returns A graph of supported assignments with no dependencies on director role spelling.
 * A foreign clause, a second functional owner or an inapplicable replacement refuses the whole
 * request. In particular, an unsupported material cannot silently receive the pack default. */
export function resolveFurnishing(
  ir: GenerationIR,
  metadata: Catalog,
): readonly Furnishing[] | undefined {
  if (
    !ir.entities.length ||
    ir.entities.length > capacity ||
    ir.rules.length ||
    ir.commit.groups?.length ||
    ir.commit.allowPartial ||
    Object.keys(ir.shapes).length ||
    canonicalJson(ir.scope) !== canonicalJson(roomScope)
  )
    return;
  const roles = new Map(ir.entities.map((role) => [role.id, role.type]));
  const stations = new Map<LocalId, LocalId>(),
    reversed = new Set<LocalId>();
  const facing = new Map<
    LocalId,
    { readonly station: LocalId; readonly root: Constraint; readonly away: boolean }
  >();
  const choices = new Map<LocalId, Record<string, string>>();
  const parameters: ReadonlyMap<string, Readonly<Record<string, readonly string[]>>> = new Map(
    Object.entries(p.parameters),
  );
  for (const constraint of ir.constraints) {
    const expr = constraint.expression;
    if (constraint.strength !== "hard" || expr.kind !== "call" || expr.args.length !== 2) return;
    const target = ref(expr.args[0]),
      value = expr.args[1];
    if (!target || !value) return;
    if (expr.op === p.assigned) {
      const member = ref(value);
      if (
        !member ||
        roles.get(target) !== p.station ||
        roles.get(member) !== p.member ||
        (stations.has(member) && stations.get(member) !== target)
      )
        return;
      stations.set(member, target);
    } else if (expr.op === p.toward || expr.op === p.away) {
      const member = ref(value);
      if (!member || roles.get(target) !== p.station || roles.get(member) !== p.member) return;
      const away = expr.op === p.away,
        prior = facing.get(member);
      // Preserve exact ordered endpoints even if the authored facing constraint
      // sorts before its assignment. Facing alone must never create a station.
      if (prior && (prior.station !== target || prior.away !== away)) return;
      facing.set(member, { station: target, root: constraint, away });
    } else {
      const field = expr.op === p.wood ? "wood" : expr.op === p.style ? "style" : undefined;
      const range = parameters.get(roles.get(target) ?? "");
      if (
        !field ||
        value.kind !== "literal" ||
        typeof value.value !== "string" ||
        !range?.[field]?.includes(value.value)
      )
        return;
      const chosen = choices.get(target) ?? {};
      if (chosen[field] !== undefined && chosen[field] !== value.value) return;
      chosen[field] = value.value;
      choices.set(target, chosen);
    }
  }
  for (const [member, requirement] of facing) {
    if (stations.get(member) !== requirement.station) return;
    if (requirement.away) reversed.add(member);
  }
  for (const directive of ir.overrides) {
    const { role } = directive.selector,
      expr = directive.replacement.expression;
    if (
      directive.rule !== p.useRule ||
      directive.effect !== "orientation" ||
      directive.replacement.strength !== "hard" ||
      expr.kind !== "call" ||
      expr.op !== p.away ||
      !stations.has(role) ||
      ref(expr.args[0]) !== stations.get(role) ||
      ref(expr.args[1]) !== role
    )
      return;
    reversed.add(role);
  }
  const result: Furnishing[] = [];
  for (const role of ir.entities) {
    if (
      role.reuse !== "new" ||
      role.worldRef ||
      role.design ||
      role.subject ||
      !parameters.has(role.type)
    )
      return;
    const offers = metadata.providersForType(role.type, floorContext);
    const selected = offers[0];
    // The current installation has one linked algorithm per physical output. Never take
    // the first row as a preference if another implementation is introduced.
    if (offers.length !== 1 || !selected) return;
    const station = stations.get(role.id);
    const direction = facing.get(role.id);
    result.push({
      role: role.id,
      owner: parseDurableId("layout:" + role.id, ""),
      type: parseSymbol(role.type, ""),
      provider: parseSymbol(selected.id, ""),
      params: choices.get(role.id) ?? {},
      ...(station && { station }),
      reversed: reversed.has(role.id),
      ...(direction?.away && { hardAway: direction.root }),
    });
  }
  return result;
}

/**
 * In this pack toward and away have strictly opposite dot-product signs on the
 * same directed pair. A mandatory away root therefore precludes the customary
 * toward effect for *every* pose, independently of how many the worker tried.
 * Reuse the normal member-scoped override machinery and its root provenance.
 * The author’s hard root still runs; service, clearance and other members retain
 * their original supports. An existing scoped replacement remains authoritative.
 * @param ir - Original admitted request. Its hash, rules and overrides remain immutable.
 * @param roles - Resolved explicit assignments and any pair-checked hard orientation roots.
 * @returns Evaluation context including only these proved, role-specific exclusions.
 */
export function facingContext(ir: GenerationIR, roles: readonly Furnishing[]): GenerationIR {
  const covered = new Set(
    ir.overrides
      .filter((d) => d.rule === p.useRule && d.effect === "orientation")
      .map((d) => d.selector.role),
  );
  const exclusions: RuleOverride[] = [];
  for (const role of roles) {
    if (role.hardAway === undefined || covered.has(role.role)) continue;
    exclusions.push({
      id: role.hardAway.id,
      rule: p.useRule,
      effect: parseLocalId("orientation", ""),
      selector: { role: role.role },
      replacement: role.hardAway,
    });
  }
  return exclusions.length === 0 ? ir : { ...ir, overrides: [...ir.overrides, ...exclusions] };
}
