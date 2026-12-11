import { rotateVector } from "@scenurgy/asset-sdk";
import type { Catalog, GenerationIR } from "@scenurgy/contracts";
import type { GenerationSnapshot } from "@scenurgy/generation";
import { floorPolicy as p, verifyFloorLayout } from "@scenurgy/interior-pack";
import { known, unknown, LogicalSession } from "@scenurgy/solver";
import type { CatalogRuleProjection, OperationEvaluator } from "@scenurgy/solver";
import type { Furnishing } from "./demand";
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

/** @param ir - Untouched public admission. @param metadata - Pinned type hierarchy.
 * @param programs - Trusted, formally scoped pack rules. @param snapshot - Attempt read root.
 * @param roles - Allowed fresh identities. @param data - Measured reference geometry for this branch.
 * @param signal - Attempt lifetime. @returns True only when the independent distance, orientation
 * and material probes satisfy the original request and all active rule effects. */
export function satisfiesFloor(
  ir: GenerationIR,
  metadata: Catalog,
  programs: CatalogRuleProjection,
  snapshot: GenerationSnapshot,
  roles: readonly Furnishing[],
  data: Installation,
  signal: AbortSignal,
): boolean {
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
  const operations = new Map<string, OperationEvaluator>([
    [p.assigned, pair(() => true)],
    [p.needs, pair((a, b) => data.observed.has(a.role) && data.observed.has(b.role))],
    [p.clear, pair(() => allClear)],
    [p.toward, facing(1)],
    [p.away, facing(-1)],
    [p.wood, field("wood")],
    [p.style, field("style")],
  ]);
  const scopes = roles.map((r) => ({
    role: r.role,
    existing: [],
    existingComplete: true,
    freshComplete: true,
    fresh: [{ id: r.owner, types: [r.type] }],
  }));
  const session = new LogicalSession(ir, snapshot.head, snapshot.view, metadata, scopes, {
    catalogRules: programs,
    operations,
    environment: (bindings) => ({
      roles: bindings,
      shapes: ir.shapes,
      read: missing,
      members: (owner, via, type) => ({
        members: via === p.assigned ? edges.filter((e) => e.from === owner).map((e) => e.to) : [],
        // Only the fresh installation is complete. Access obligations originate
        // exclusively from the triggered rule, never a copied list of claims.
        complete: type === p.member && (via === p.assigned || via === p.needs),
      }),
    }),
  });
  const outcome = session.step(256, signal);
  return (
    allClear &&
    outcome.kind === "Witness" &&
    roles.every((r) => outcome.assignment[r.role] === r.owner)
  );
}
