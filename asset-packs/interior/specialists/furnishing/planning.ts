import type { GenerationIR } from "@scenurgy/contracts";
import type { GenerationUnresolved } from "@scenurgy/generation";
import { strongerTrialFailure } from "@scenurgy/solver";
import type { ExpandedConstructiveGoals } from "@scenurgy/solver";
import type { FurnishingPlan } from "./demand";
import { capacity, support } from "./catalog";
import type { FloorCatalog } from "./catalog";
import { resolveFurnishing } from "./demand";
import { refuse } from "./placement";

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
  readonly constructive: ExpandedConstructiveGoals;
  readonly domains: FurnishingPlan["domains"];
}

/** Compile once at the grant boundary. Keep the original ticket for identity and retries.
 * @param ir - Immutable admitted roots.
 * @param edition - Verified pack rules, stock and authority domain.
 * @param allowed - Concrete host-approved output types, possibly empty.
 * @param occupied - Existing revision only admits readback of retained owners.
 * @param expand - Planner bound to the admitted ticket and remaining delivery allowance.
 * @returns Grounded obligations and the full bounded alternative domains before any World mutation.
 */
export function planFloorGoals(
  ir: GenerationIR,
  edition: FloorCatalog,
  allowed: readonly string[],
  occupied: boolean,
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
  const existing =
    ir.entities.every((role) => role.reuse !== "new") &&
    (occupied || ir.entities.some((role) => role.reuse === "existing-only" || role.worldRef));
  if (
    existing &&
    (ir.rules.length || ir.overrides.length || ir.entities.some((r) => r.subject || r.design))
  )
    return refuse("Unsupported");

  // Expansion never confers authority. The same allowlist independently filters
  // every concrete offer, including direct roles with no constructive supports.
  const expanded = expand(existing ? [] : allowed);
  const declared = new Set(ir.entities.map((r) => r.id));
  const branches: FloorBranch[] = [];
  let reason = expanded.reason;
  for (const constructive of expanded.alternatives) {
    const fresh = (): FurnishingPlan | GenerationUnresolved => {
      if (!constructive.ir.entities.length) return refuse("Unsupported");
      if (existing) return { domains: [] };
      // The empty survey cannot invent a retained owner to satisfy a denied fresh grant.
      if (
        constructive.ir.entities.some(
          (role) => !declared.has(role.id) && role.reuse === "existing-only",
        )
      )
        return refuse("GenesisDenied");
      const found = resolveFurnishing(constructive.ir, metadata, edition);
      if (!found || typeof found === "string") return refuse(found ?? "Unsupported");
      const domains = found.domains.map((rows) => rows.filter((row) => allowed.includes(row.type)));
      return domains.some((rows) => !rows.length) ? refuse("GenesisDenied") : { domains };
    };
    const plan = fresh();
    if ("domains" in plan) branches.push({ constructive, domains: plan.domains });
    else reason = strongerTrialFailure(reason ?? "RejectedAssignment", plan.reason);
  }
  return branches.length
    ? { kind: "Planned" as const, existing, branches, reason }
    : refuse(reason ?? "Unsupported");
}
