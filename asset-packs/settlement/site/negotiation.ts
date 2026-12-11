import {
  negotiateSpecialists,
  type SpecialistMethod,
  type SpecialistNetwork,
} from "@scenurgy/generation";
import type { SpatialBudget } from "@scenurgy/spatial-solver";
import type { SitePlan, SiteRequest, SiteResult } from "./model";
import type { Terrain } from "./terrain";

/** Only the hydrology producer owns this provisional surface. The parcel specialist
 * may level its private copy, verify physical contacts and ask for a different surface. */
type Evidence =
  | { readonly kind: "surface"; readonly field: Terrain; readonly variant: number }
  | { readonly kind: "layout"; readonly plan: SitePlan };

const failed = { kind: "Unresolved", reason: "SearchExhausted" } as const;
const surface = "site:hydrology",
  joint = "site:placement";

/** @param request - Selected service suppliers, frame and protected survey.
 * @param budget - Shared spatial work account, including discarded fields and footprint probes.
 * @param max - Initial allowance, used to divide the remaining work fairly across field samples.
 * @param make - Propose one field from a stable variant index, without committing it.
 * @param place - Solve coupled footprints, contacts, approaches and roads on that surface.
 * @param valid - Independent verification on the resulting modified surface and actual poses.
 * @param variants - Number of admissible field samples. A retained surface has one fixed value.
 * @param trace - Optional bounded observer for this worker invocation.
 * @returns A checked detached plan, or a classified failure of this finite sampling regime. */
export function negotiateSite(
  request: SiteRequest,
  budget: SpatialBudget,
  max: number,
  make: (variant: number) => Terrain | undefined,
  place: (field: Terrain, variant: number, until: number) => SitePlan | undefined,
  valid: (plan: SitePlan) => boolean,
  variants: number,
  trace?: SpecialistNetwork<Evidence>["trace"],
): SiteResult {
  // The first field receives one share. Unused work stays available to subsequent
  // fields, and no field can charge a fresh quota after its dependencies backtrack.
  const surfaces: SpecialistMethod<Evidence>[] = Array.from({ length: variants }, (_, variant) => ({
    id: "site:surface." + String(variant),
    cost: variant,
    propose() {
      const field = make(variant);
      return field ? { kind: "Produced", value: { kind: "surface", field, variant } } : failed;
    },
    verify: (value) =>
      (value.kind === "surface" &&
        value.variant === variant &&
        value.field.tiles.length === request.size * request.size &&
        value.field.rivers.length === request.rivers &&
        value.field.lakes.length === request.lakes) ||
      failed,
  }));
  const parcels: SpecialistMethod<Evidence> = {
    id: "site:gradedFootprints",
    cost: 0,
    propose(inputs) {
      const measured = inputs.get(surface);
      if (!measured) return { kind: "Needs", reads: [surface] };
      if (measured.kind !== "surface") return failed;
      const until = Math.ceil((max * (measured.variant + 1)) / variants);
      const plan = place(measured.field, measured.variant, until);
      return plan ? { kind: "Produced", value: { kind: "layout", plan } } : failed;
    },
    verify: (value) => (value.kind === "layout" && valid(value.plan)) || failed,
  };
  const methods = new Map<string, readonly SpecialistMethod<Evidence>[]>([
    [surface, surfaces],
    [joint, [parcels]],
  ]);
  const result = negotiateSpecialists<Evidence>({
    goals: [joint],
    methods: (key) => methods.get(key) ?? [],
    maxWork: max,
    debit: (n) => {
      budget.spend(n);
    },
    ...(trace && { trace }),
    // Levelled pads can change heights and constructed berths can add water. Named
    // watercourse paths and basin memberships belong to the field and must survive.
    check({ values }) {
      const input = values.get(surface),
        layout = values.get(joint);
      return (
        (input?.kind === "surface" &&
          layout?.kind === "layout" &&
          input.field.rivers === layout.plan.rivers &&
          input.field.lakes === layout.plan.lakes) ||
        failed
      );
    },
  });
  if (result.kind === "Witness") {
    const value = result.value.values.get(joint);
    if (value?.kind === "layout")
      return { kind: "Witness", plan: structuredClone(value.plan), work: budget.used };
    throw Error("Missing verified layout");
  }
  return {
    kind: "Unresolved",
    reason:
      budget.used >= max || result.reason === "BudgetExceeded"
        ? "BudgetExceeded"
        : "SearchExhausted",
    detail: "No jointly measured terrain, footprint and route in the searched alternatives",
  };
}
