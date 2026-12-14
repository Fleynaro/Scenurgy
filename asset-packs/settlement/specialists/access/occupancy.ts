import { canonicalJson, parseDurableId } from "@scenurgy/contracts";
import type { DurableId, GenerationIR } from "@scenurgy/contracts";
import { columnConflict, surveyColumns } from "@scenurgy/world";
import type { PlanarReservation, WorldView } from "@scenurgy/world";
import { accessPolicyIds as p } from "../../semantics/access-vocabulary";
import { accessAreaId, accessClaimId, accessScope } from "./evidence";
import type { AccessRoles } from "./observations";
import type { AccessInstallation } from "./catalog";

/** Host work ceiling for enumerating and independently reconstructing scoped membership. */
export const membershipLimit = 16;
export const accessBounds = (scope: GenerationIR["scope"]) => ({
  min: [scope.min[0], scope.min[2]] as const,
  max: [scope.max[0], scope.max[2]] as const,
});

/** A new local request may use an existing area, a passage or both. The captured owner map
 * distinguishes an installed provider from an instance of its design in this World. */
export interface AccessAddress {
  readonly area: DurableId;
  /** True only when the captured root permits genesis for this specific area trial. */
  readonly freshArea: boolean;
  readonly claim: DurableId;
  readonly owners: ReadonlyMap<DurableId, DurableId>;
  readonly retained?: PlanarReservation;
  readonly members: readonly PlanarReservation[];
}

/** @param base - Historical preferred name for the first instance. @param used - Immutable
 * index retaining even tombstones. @returns A free identity or a bounded refusal. */
function vacant(base: DurableId, used: (id: DurableId) => boolean) {
  if (!used(base)) return base;
  for (let index = 2; index <= 101; index++) {
    const suffix = "." + String(index),
      id = parseDurableId(base.slice(0, 192 - suffix.length) + suffix, "");
    if (!used(id)) return id;
  }
  return undefined;
}

/** @param view - Current whole-World read. @param ir - Authorized scoped requirements.
 * @param roles - Roles selected by the installed interface. @param edition - Verified options.
 * @returns Bound identities and every old passage in the selected area's membership. A column
 * can be shared only by reusing its proven passage. A different or dead owner stays protected. */
export function accessAddresses(
  view: WorldView,
  ir: GenerationIR,
  roles: AccessRoles,
  edition: AccessInstallation,
):
  | {
      readonly alternatives: readonly AccessAddress[];
      readonly reason?: "BudgetExceeded" | "IncompleteContext";
    }
  | "RejectedAssignment"
  | "IncompleteContext"
  | "BudgetExceeded" {
  const footprint = accessBounds(ir.scope);
  const survey = surveyColumns(view, accessScope.frame, 100);
  if (survey.kind === "BudgetExceeded") return survey.kind;
  const area = ir.entities.find((r) => r.id === roles.area),
    passage = ir.entities.find((r) => r.id === roles.passage);
  if (!area || !passage) return "IncompleteContext";
  const inventory = survey.columns.flatMap(({ claim }) => {
    const value = claim && view.reservation(claim);
    return value && value.obligation === accessClaimId ? [value] : [];
  });
  const held = inventory.find((r) => canonicalJson(r.bounds) === canonicalJson(footprint));
  if (
    survey.columns.some(
      ({ bounds, claim }) => (!held || claim !== held.id) && columnConflict(bounds, footprint),
    )
  )
    return "RejectedAssignment";
  if (held) {
    const owner = view.entity(held.owner);
    if (
      passage.reuse === "new" ||
      (passage.worldRef && passage.worldRef !== held.owner) ||
      owner?.status !== "live" ||
      (passage.design && passage.design !== owner.design) ||
      !owner.types.some((t) => edition.metadata.isSubtype(t, passage.type))
    )
      return "RejectedAssignment";
  } else if (passage.reuse === "existing-only" || passage.worldRef) return "RejectedAssignment";

  const areas = view.byType(p.area, undefined, membershipLimit + 1);
  if (areas.length > membershipLimit) return "BudgetExceeded";
  const eligible = areas.filter(
    (e) => e.status === "live" && (!area.worldRef || e.id === area.worldRef),
  );
  // Prefer an established edge, then other compatible live areas, then permitted creation.
  // Each candidate receives a separate mutation grant and can fail an independent peer survey.
  const candidates: DurableId[] = [];
  const prior = held
    ? view.relations(held.owner, p.member, "in", undefined, membershipLimit + 1).map((e) => e.from)
    : [];
  if (prior.length > membershipLimit) return "BudgetExceeded";
  if (area.reuse !== "new") {
    candidates.push(
      ...eligible
        .map((e) => e.id)
        .sort((a, b) => Number(prior.includes(b)) - Number(prior.includes(a))),
    );
  }
  let reason: "BudgetExceeded" | "IncompleteContext" | undefined;
  if (area.reuse !== "existing-only" && !area.worldRef) {
    const id = areas.length < membershipLimit && vacant(accessAreaId, (id) => !!view.entity(id));
    if (id) candidates.push(id);
    else reason = "BudgetExceeded";
  }
  if (!candidates.length) return reason ?? "RejectedAssignment";
  if (!held && survey.columns.length >= 100) return "BudgetExceeded";
  const claim = held?.id ?? vacant(accessClaimId, (id) => !!view.reservation(id));
  if (!claim) return "BudgetExceeded";
  const owners = new Map<DurableId, DurableId>();
  for (const link of edition.providers) {
    if (held) {
      if (link.design === view.entity(held.owner)?.design) owners.set(link.owner, held.owner);
      continue;
    }
    const id = vacant(
      link.owner,
      (id) => !!view.entity(id) || candidates.includes(id) || [...owners.values()].includes(id),
    );
    if (!id) return "BudgetExceeded";
    owners.set(link.owner, id);
  }
  const alternatives: AccessAddress[] = [];
  for (const areaOwner of candidates) {
    const outgoing = view.relations(areaOwner, p.member, "out", undefined, membershipLimit + 1);
    const joined =
      new Set(outgoing.map((e) => e.to)).size +
      Number(!held || !outgoing.some((e) => e.to === held.owner));
    if (
      joined > membershipLimit ||
      (prior.length === membershipLimit && !prior.includes(areaOwner))
    ) {
      reason = "BudgetExceeded";
      continue;
    }
    const members = outgoing.flatMap((e) => {
      const claim = inventory.find((r) => r.owner === e.to);
      return claim && view.entity(e.to)?.status === "live" ? [claim] : [];
    });
    if (members.length !== outgoing.length) {
      reason ??= "IncompleteContext";
      continue;
    }
    alternatives.push({
      area: areaOwner,
      freshArea: !view.entity(areaOwner),
      claim,
      owners,
      ...(held && { retained: held }),
      members,
    });
  }
  return { alternatives, ...(reason && { reason }) };
}
