import { parseSymbol, freezeData } from "@scenurgy/contracts";
import { rotateVector } from "@scenurgy/asset-sdk";
import type { FloorCatalog } from "./catalog";
import type { GenerationIR, DurableId } from "@scenurgy/contracts";
import type { GenerationSnapshot, GenerationUnresolved } from "@scenurgy/generation";
import { floorPolicy as p, verifyFloorLayout } from "@scenurgy/interior-pack";
import { known, unknown, LogicalSession } from "@scenurgy/solver";
import type {
  AppliedRuleEffect,
  CatalogRuleProjection,
  OperationEvaluator,
} from "@scenurgy/solver";
import { facingContext } from "./demand";
import type { Furnishing } from "./demand";
import { refuse, scopedStock } from "./placement";
import type { Installation } from "./placement";

/** @param roles - Fresh, uniquely bound members. @returns Only the explicitly requested edges. */
export function assignments(roles: readonly Furnishing[]) {
  const owners = new Map(roles.map((r) => [r.role, r.owner]));
  return roles.flatMap((r) => {
    if (!r.station) return [];
    const from = owners.get(r.station);
    if (!from) throw Error("Missing station identity");
    return [{ from, to: r.owner, relation: p.assigned }];
  });
}

/** @param ir - Untouched public admission. @param edition - Pinned type hierarchy and operation implementations.
 * @param programs - Trusted, formally scoped pack rules. @param snapshot - Attempt read root.
 * @param roles - Independently surveyed original identities. @param data - Measured reference geometry for this branch.
 * @param signal - Attempt lifetime. @param existing - Restrict candidates to measured,
 * already published stock. The new request's local role names are independent.
 * @param captureRuleEffects - Retain measured effects for the selected witness at verification.
 * @returns A binding supported by measured facts, or a bounded refusal. */
export function bindFloor(
  ir: GenerationIR,
  edition: FloorCatalog,
  programs: CatalogRuleProjection,
  snapshot: GenerationSnapshot,
  roles: readonly Furnishing[],
  data: Installation,
  signal: AbortSignal,
  existing: boolean,
  captureRuleEffects = false,
  selected?: ReadonlyMap<string, DurableId>,
):
  | GenerationUnresolved
  | {
      readonly kind: "Bound";
      readonly bindings: Readonly<Record<string, DurableId>>;
      readonly ruleEffects?: readonly AppliedRuleEffect[];
    } {
  const { metadata } = edition;
  const edges = assignments(roles);
  const allClear = verifyFloorLayout(data.plan, data.observed);
  const missing = () => unknown("UnmeasuredFloorUse");
  const pair =
    (check: (a: Furnishing, b: Furnishing) => boolean): OperationEvaluator =>
    ([a, b]) => {
      if (a?.kind !== "known" || b?.kind !== "known") return missing();
      const first = roles.find((r) => r.owner === a.value),
        second = roles.find((r) => r.owner === b.value);
      if (!first || !second) return missing();
      return known(second.station === first.role && check(first, second));
    };
  // Forward is actual local +Z transformed into the host frame. The dot product
  // with the target direction disambiguates a scoped 180° reversal.
  const facing = (sign: number) =>
    pair((station, member) => {
      const a = data.observed.get(station.role),
        b = data.observed.get(member.role);
      if (!a || !b) return false;
      const [x, , z] = rotateVector([0, 0, 1], b.pose.rotation);
      return (
        sign *
          (x * (a.pose.position[0] - b.pose.position[0]) +
            z * (a.pose.position[2] - b.pose.position[2])) >
        0
      );
    });
  const field =
    (name: "wood" | "style"): OperationEvaluator =>
    ([target, value]) => {
      if (target?.kind !== "known" || value?.kind !== "known") return missing();
      const role = roles.find((r) => r.owner === target.value);
      const recipe = role && data.bindings.get(role.role)?.recipe;
      if (
        !recipe ||
        !("parameters" in recipe) ||
        !recipe.parameters ||
        typeof recipe.parameters !== "object"
      )
        return missing();
      const params = recipe.parameters;
      const actual =
        name === "wood" && "wood" in params
          ? params.wood
          : name === "style" && "style" in params
            ? params.style
            : undefined;
      return known(actual === value.value);
    };
  // A unary goal needs physical observations of both endpoints and the complete
  // verified clearance graph. No inferred membership alone can discharge it.
  const eligible = existing || selected ? scopedStock(data, ir.scope) : undefined;
  const supportsUse = (surface: Furnishing) =>
    allClear &&
    (!eligible || eligible.has(surface.role)) &&
    metadata.isSubtype(surface.type, p.surface) &&
    data.observed.has(surface.role) &&
    roles.some(
      (member) =>
        member.station === surface.role &&
        metadata.isSubtype(member.type, p.seating) &&
        data.observed.has(member.role),
    );
  const seated: OperationEvaluator = ([value]) => {
    if (value?.kind !== "known") return missing();
    const surface = roles.find((r) => r.owner === value.value);
    return surface ? known(supportsUse(surface)) : missing();
  };
  const operations = new Map<string, OperationEvaluator>([
    [p.seatedWork, () => known(roles.some(supportsUse))],
    [p.seatedUse, seated],
    [p.assigned, pair(() => true)],
    [p.needs, pair((a, b) => data.observed.has(a.role) && data.observed.has(b.role))],
    [p.clear, pair(() => allClear)],
    [p.toward, facing(1)],
    [p.away, facing(-1)],
    [p.wood, field("wood")],
    [p.style, field("style")],
  ]);
  // Only measured entity operands of this invocation cross the pack boundary.
  // Recreate the same read port at F11. Unknown inputs cannot certify a goal.
  for (const { symbol, evaluate, requiresType } of edition.predicates) {
    if (operations.has(symbol.id)) throw RangeError("Duplicate floor predicate " + symbol.id);
    operations.set(symbol.id, (args) => {
      if (args.some((a) => a.kind !== "known")) return missing();
      const observations = args.map((arg, i) => {
        if (arg.kind !== "known" || symbol.signature?.args[i]?.kind !== "entity") return undefined;
        const actor = roles.find((row) => row.owner === arg.value);
        if (!actor || (eligible && !eligible.has(actor.role))) return undefined;
        const fact = data.observed.get(actor.role);
        return (
          fact &&
          freezeData(structuredClone({ ...fact, type: actor.type, provider: actor.provider }))
        );
      });
      if (symbol.signature?.args.some((arg, i) => arg.kind === "entity" && !observations[i]))
        return missing();
      // A symbolic use can activate another pack before stock is chosen. It
      // cannot turn an incompatible measured body into the promised interface.
      if (requiresType !== undefined) {
        const actual = observations[0];
        if (!actual) return missing();
        if (!metadata.isSubtype(actual.type, requiresType)) return known(false);
      }
      const check = evaluate(freezeData(structuredClone(args)), (i) => observations[i]);
      return typeof check === "boolean" ? known(check) : missing();
    });
  }
  const scopes = ir.entities.map((requested) => {
    // The trusted host has surveyed this entire finite installation. An
    // existing-only request may search it. Fresh domains remain singletons.
    const stock = roles.filter(
      (r) => (!eligible || eligible.has(r.role)) && metadata.isSubtype(r.type, requested.type),
    );
    const bound = selected?.get(requested.id);
    const candidates = bound === undefined ? stock : stock.filter((r) => r.owner === bound);
    return {
      role: requested.id,
      existing: candidates
        .filter((r) => snapshot.view.entity(r.owner)?.status === "live")
        .map((r) => r.owner),
      existingComplete: true,
      freshComplete: true,
      fresh: existing
        ? []
        : candidates
            .filter((r) => r.role === requested.id && !snapshot.view.entity(r.owner))
            .map((r) => ({ id: r.owner, types: [r.type] })),
    };
  });
  const context = existing ? ir : facingContext(ir, roles);
  const orientation = programs.programs
    .find((rule) => rule.id === p.useRule)
    ?.derive.find((effect) => effect.id === "orientation");
  const retainedDefaults = roles.flatMap((member) => {
    if (!member.authorizedAway || !snapshot.view.asset(member.owner)) return [];
    const owner = roles.find((role) => role.role === member.station);
    if (!owner || orientation?.expression.kind !== "call")
      throw Error("Missing retained orientation rule");
    return [
      {
        rule: p.useRule,
        effect: orientation.id,
        owner: owner.owner,
        member: member.owner,
        replacement: {
          ...orientation,
          strength: "hard" as const,
          expression: { ...orientation.expression, op: parseSymbol(p.away, "") },
        },
      },
    ];
  });

  const session = new LogicalSession(
    context,
    snapshot.head,
    snapshot.view,
    metadata,
    scopes,
    {
      catalogRules: { ...programs, retainedDefaults },
      operations,
      environment: (bindings) => ({
        roles: bindings,
        shapes: ir.shapes,
        read: missing,
        members: (owner, via, type) => ({
          members:
            via === p.assigned
              ? edges
                  .filter(
                    (e) =>
                      e.from === owner &&
                      roles.some((r) => r.owner === e.to && metadata.isSubtype(r.type, type)),
                  )
                  .map((e) => e.to)
              : [],
          // The whole surveyed installation is complete. Access obligations originate
          // exclusively from the triggered rule, never a copied list of claims.
          complete: via === p.assigned || via === p.needs,
        }),
      }),
    },
    undefined,
    undefined,
    { captureRuleEffects },
  );
  const outcome = session.step(256, signal);
  signal.throwIfAborted();
  if (!allClear || outcome.kind === "Refuted") return refuse("RejectedAssignment");
  if (outcome.kind !== "Witness")
    return refuse(
      outcome.kind === "Running" ||
        (outcome.kind === "Unresolved" &&
          outcome.reasons.some((reason) => reason.includes("Budget")))
        ? "BudgetExceeded"
        : "IncompleteContext",
    );
  // A retained permission was already checked for its exact pair above. A physical
  // pose by itself never recovers authority, and a fresh pose cannot exclude alternatives.
  if (outcome.defaultDefeat !== undefined) return refuse("IncompleteContext");
  const pairs: [string, DurableId][] = [];
  for (const entity of ir.entities) {
    const selected = roles.find((row) => row.owner === outcome.assignment[entity.id]);
    if (
      !selected ||
      !metadata.isSubtype(selected.type, entity.type) ||
      (!existing && selected.role !== entity.id)
    )
      return refuse("RejectedAssignment");
    pairs.push([entity.id, selected.owner]);
  }
  return {
    kind: "Bound",
    bindings: Object.fromEntries(pairs),
    ...(outcome.ruleEffects && { ruleEffects: outcome.ruleEffects }),
  };
}
