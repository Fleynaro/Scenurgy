import type { GenerationIR } from "@scenurgy/contracts";
import type { GenerationUnresolved } from "@scenurgy/generation";
import { strongerTrialFailure } from "@scenurgy/solver";
import type { ExpandedConstructiveGoals } from "@scenurgy/solver";
import type { FurnishingPlan } from "./demand";
import { floorPolicy as p } from "@scenurgy/interior-pack";
import { capacity, support } from "./catalog";
import type { FloorCatalog } from "./catalog";
import { resolveFurnishing } from "./demand";
import { refuse } from "./placement";
import type { WorldView } from "@scenurgy/world";
import { floorInventory, floorOwner, floorRecordLimit, identityDomains } from "./retained";

/** An independent host can narrow the eligible concrete outputs and the trial allowance.
 * Neither can be supplied in a World.Generate command. */
export interface FloorLimits {
  /** Concrete output types permitted for genesis. Empty denies all creation. */
  readonly genesisTypes?: readonly string[];
  /** Maximum joint physical assignments per delivery, including failed branches. */
  readonly maxBranches?: number;
}

/** Every authorizable branch carries its own identities, directed assignments and verified closure. */
export interface FloorBranch {
  /** A read-only alternative may rematch renamed locals on the entire measured graph. */
  readonly existing: boolean;
  readonly constructive: ExpandedConstructiveGoals;
  readonly domains: FurnishingPlan["domains"];
}

/** Compile once at the grant boundary. Keep the original ticket for identity and retries.
 * @param ir - Immutable admitted roots.
 * @param edition - Verified pack rules, stock and authority domain.
 * @param allowed - Concrete host-approved output types, possibly empty.
 * @param view - Complete retained owner and construction inventory at the attempted revision.
 * @param expand - Planner bound to the admitted ticket and remaining delivery allowance.
 * @returns Grounded obligations and the full bounded alternative domains before any World mutation.
 */
export function planFloorGoals(
  ir: GenerationIR,
  edition: FloorCatalog,
  allowed: readonly string[],
  view: WorldView,
  expand: (types: readonly string[]) => {
    readonly alternatives: readonly ExpandedConstructiveGoals[];
    readonly reason?: GenerationUnresolved["reason"];
  },
) {
  const { metadata } = edition;
  if (ir.entities.length > capacity) return refuse("BudgetExceeded");
  if (
    ir.commit.groups?.length ||
    ir.commit.allowPartial ||
    ir.scope.frame !== support.frame ||
    Object.keys(ir.shapes).length
  )
    return refuse("Unsupported");
  const { objects, recordCount } = floorInventory(view, edition);
  if (objects.length > capacity) return refuse("BudgetExceeded");
  const readOnly = objects.length > 0 && ir.entities.every((role) => role.reuse !== "new");
  const declared = new Set(ir.entities.map((r) => r.id));
  const branches: FloorBranch[] = [];
  let reason: GenerationUnresolved["reason"] | undefined;
  const failed = (why: GenerationUnresolved["reason"]) => {
    reason = strongerTrialFailure(reason ?? "RejectedAssignment", why);
  };
  // Read-only closure has its own genesis policy. Inferred compatible roles then bind to
  // existing-only, even when an independent installation denies every creation.
  if (readOnly) {
    const reuse = expand([]);
    for (const constructive of reuse.alternatives) {
      if (
        constructive.ir.entities.length &&
        !constructive.ir.entities.some((r) => r.reuse === "new")
      )
        branches.push({ constructive, domains: [], existing: true });
    }
    if (reuse.reason && !branches.length) failed(reuse.reason);
  }
  const expanded = expand(allowed);
  if (expanded.reason) failed(expanded.reason);
  for (const constructive of expanded.alternatives) {
    if (!constructive.ir.entities.length) {
      failed("Unsupported");
      continue;
    }
    if (
      !objects.length &&
      constructive.ir.entities.some(
        (role) => !declared.has(role.id) && role.reuse === "existing-only",
      )
    ) {
      failed("GenesisDenied");
      continue;
    }
    // A read-only predicate on named existing objects has already had its complete
    // logical trial. Only an explicitly required assignment could add a new edge.
    if (
      readOnly &&
      constructive.ir.entities.every((r) => r.reuse === "existing-only" || r.worldRef) &&
      !constructive.ir.constraints.some(
        (c) => c.expression.kind === "call" && c.expression.op === p.assigned,
      )
    )
      continue;
    const found = resolveFurnishing(constructive.ir, metadata, edition);
    if (!found || typeof found === "string") {
      failed(found ?? "Unsupported");
      continue;
    }
    const used = new Set<string>();
    const choices = found.domains.map((offers): (readonly (typeof offers)[number][])[] => {
      const role = constructive.ir.entities.find((r) => r.id === offers[0]?.role);
      if (!role) throw Error("Unbound furnishing offer");
      const candidates: (readonly (typeof offers)[number][])[] =
        role.reuse === "new"
          ? []
          : objects.flatMap((entity) => {
              if (role.worldRef && role.worldRef !== entity.id) return [];
              const binding = view.asset(entity.id);
              const row = offers.find(
                (r) => r.type === entity.types[0] && r.provider === binding?.recipe.provider,
              );
              return row ? [[{ ...row, owner: entity.id, retained: true as const }]] : [];
            });
      if (role.reuse !== "existing-only" && !role.worldRef) {
        const owner = floorOwner(role.id, view, used);
        const fresh =
          owner && offers.filter((r) => allowed.includes(r.type)).map((r) => ({ ...r, owner }));
        if (fresh?.length) candidates.push(fresh);
      }
      return candidates;
    });
    if (choices.some((rows) => !rows.length)) {
      failed(
        constructive.ir.entities.some((r) => r.reuse === "existing-only" || r.worldRef)
          ? "RejectedAssignment"
          : "GenesisDenied",
      );
      continue;
    }
    const effort = { remaining: 4096 };
    for (const domains of identityDomains(choices, effort)) {
      // The read-only logical session already considered all retained identities. A mixed
      // branch may still add a measured, explicitly required edge between retained bodies.
      const fresh = domains.filter((rows) => !rows[0]?.retained).length;
      // Cold readback must fit the same inventory after publication, including remote foreign
      // bodies that do not overlap the floor and hence occupy no solver exclusion slots.
      if (objects.length + fresh > capacity || recordCount + fresh > floorRecordLimit) {
        failed("BudgetExceeded");
        continue;
      }
      if (branches.length >= 32) {
        failed("BudgetExceeded");
        break;
      }
      branches.push({ constructive, domains, existing: false });
    }
    if (effort.remaining < 0) failed("BudgetExceeded");
  }
  return branches.length
    ? { kind: "Planned" as const, branches, reason }
    : refuse(reason ?? "Unsupported");
}
