import type { GenerationIR } from "@scenurgy/contracts";
import { expandConstructiveGoals } from "@scenurgy/solver";
import type { GenerationUnresolved } from "@scenurgy/generation";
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

/** Compile once at the grant boundary. Keep the original ticket for identity and retries.
 * @param ir - Immutable admitted roots.
 * @param edition - Verified pack rules, stock and authority domain.
 * @param allowed - Concrete host-approved output types, possibly empty.
 * @param occupied - Existing revision only admits readback of retained owners.
 * @param maxWork - Remaining goal expansion visits across attempts of the same delivery.
 * @returns Grounded obligations and the full bounded alternative domains before any World mutation.
 */
export function planFloorGoals(
  ir: GenerationIR,
  edition: FloorCatalog,
  allowed: readonly string[],
  occupied: boolean,
  maxWork: number,
) {
  const { metadata, goals } = edition;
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
  const constructive = expandConstructiveGoals(ir, metadata, goals, {
    genesisTypes: existing ? [] : allowed,
    maxRoles: capacity,
    maxWork,
  });
  if (constructive.kind === "Unresolved") {
    const reason: GenerationUnresolved["reason"] =
      constructive.reason === "BudgetExceeded"
        ? "BudgetExceeded"
        : constructive.reason === "GenesisDenied"
          ? "GenesisDenied"
          : "Unsupported";
    return refuse(reason);
  }
  if (!constructive.ir.entities.length) return refuse("Unsupported");
  if (existing) return { kind: "Reuse" as const, constructive };
  // The empty floor has no existing candidates. A bind-compatible slot
  // narrowed to existing-only by a denied grant cannot silently become new.
  const declared = new Set(ir.entities.map((r) => r.id));
  if (
    constructive.ir.entities.some(
      (role) => !declared.has(role.id) && role.reuse === "existing-only",
    )
  )
    return refuse("GenesisDenied");
  const found = resolveFurnishing(constructive.ir, metadata, edition);
  if (!found || typeof found === "string") return refuse(found ?? "Unsupported");
  const domains = found.domains.map((rows) => rows.filter((r) => allowed.includes(r.type)));
  if (domains.some((rows) => !rows.length)) return refuse("GenesisDenied");
  return { kind: "Fresh" as const, domains, constructive };
}
