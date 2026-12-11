import { canonicalJson, parseDurableId, parseSymbol } from "@scenurgy/contracts";
import type {
  Catalog,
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
    result.push({
      role: role.id,
      owner: parseDurableId("layout:" + role.id, ""),
      type: parseSymbol(role.type, ""),
      provider: parseSymbol(selected.id, ""),
      params: choices.get(role.id) ?? {},
      ...(station && { station }),
      reversed: reversed.has(role.id),
    });
  }
  return result;
}
