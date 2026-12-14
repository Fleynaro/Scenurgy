import { canonicalJson } from "@scenurgy/contracts";
import type { DurableId, GenerationIR } from "@scenurgy/contracts";
import type { GenerationSnapshot } from "@scenurgy/generation";
import type { OperationObservation } from "@scenurgy/telemetry";
import { columnConflict } from "@scenurgy/world";
import type { OccupiedColumn, PlanarReservation, WorldJournal } from "@scenurgy/world";
import { accessPolicyIds } from "../../semantics/access-vocabulary";
import type { AccessInstallation } from "./catalog";
import {
  accessClaimId,
  accessContext,
  accessScope,
  accessWitness,
  prepareAccess,
} from "./evidence";
import type { AccessOffer } from "./evidence";
import type { AccessRoles } from "./observations";
import { membershipLimit } from "./occupancy";

type Scope = GenerationIR["scope"];
/** @param snapshot - Immutable World, timeline, seed, catalog and revision.
 * @param scope - Surveyed envelope for this one passage. @param roles - Scoped logical roles.
 * @param installation - Exact linked physical operations. @param signal - Measurement lifetime.
 * @param observe - Optional diagnostic spans. @param selected - Owner to remeasure independently.
 * @param owners - Granted identities of provider instances in this branch.
 * @returns Survey, derived rules and native geometry proposals for this exact envelope. */
export function measure(
  snapshot: GenerationSnapshot,
  scope: Scope,
  roles: AccessRoles,
  installation: AccessInstallation,
  signal: AbortSignal,
  observe?: (phase: string) => OperationObservation | undefined,
  selected?: DurableId,
  owners?: ReadonlyMap<DurableId, DurableId>,
) {
  const { head } = snapshot;
  return prepareAccess(
    {
      ...accessContext,
      scope,
      world: head.world,
      timeline: head.timeline,
      catalog: head.catalog,
      revision: head.revision,
      seed: head.seed,
    },
    roles,
    installation,
    signal,
    observe ? (phase) => observe(phase) ?? { finish: () => {} } : undefined,
    selected,
    owners,
  );
}
type AccessPlan = NonNullable<Awaited<ReturnType<typeof measure>>>;
/** Original proof and measured native geometry at the exact creation coordinates. */
export interface HeldPassage {
  readonly offer: AccessOffer;
  readonly wet: boolean;
  readonly plan: AccessPlan;
}

/** @param journal - Authoritative history. @param snapshot - Captured revision.
 * @param held - Exact claim at this revision. @param roles - Scoped logical bindings.
 * @param installation - Trusted producer editions. @param signal - Cancellation fence.
 * @param columns - Whole-frame obligations captured once for the independent branch survey.
 * @param observe - Optional diagnostics. @returns Proven live passage. The original revision,
 * timeline, design, member edge and measured mesh must all agree before a historical offer is used. */
export async function readClaim(
  journal: WorldJournal,
  snapshot: GenerationSnapshot,
  held: PlanarReservation,
  roles: AccessRoles,
  installation: AccessInstallation,
  signal: AbortSignal,
  columns: readonly OccupiedColumn[],
  observe?: (phase: string) => OperationObservation | undefined,
): Promise<HeldPassage | undefined> {
  const { view, head } = snapshot;
  const origin = journal.batchAtRevision(held.verifiedRevision),
    actor = view.entity(held.owner);
  if (
    !origin ||
    origin.catalog !== installation.catalog ||
    held.catalog !== origin.catalog ||
    held.frame !== accessScope.frame ||
    held.obligation !== accessClaimId ||
    actor?.status !== "live" ||
    !origin.events.some(
      (e) => e.kind === "Reservation.Claim" && canonicalJson(e.reservation) === canonicalJson(held),
    ) ||
    !origin.events.some((e) => e.kind === "Entity.Genesis" && e.entity.id === held.owner) ||
    !origin.events.some(
      (e) =>
        e.kind === "Relation.Add" &&
        e.edge.relation === accessPolicyIds.member &&
        e.edge.to === held.owner,
    )
  )
    return;
  // An independent asset publisher may have bound new construction since the original claim.
  // Verify the present open column before returning even a byte-identical historical deck.
  if (
    columns.some((column) => column.claim !== held.id && columnConflict(column.bounds, held.bounds))
  )
    return;
  const memberships = view.relations(
    held.owner,
    accessPolicyIds.member,
    "in",
    undefined,
    membershipLimit + 1,
  );
  if (
    memberships.length > membershipLimit ||
    !memberships.some(
      (r) =>
        view.entity(r.from)?.status === "live" &&
        view.entity(r.from)?.types.includes(accessPolicyIds.area),
    )
  )
    return;
  const ownerMap = new Map(
    installation.providers
      .filter((p) => p.design === actor.design)
      .map((p) => [p.owner, held.owner]),
  );
  const scope: Scope = {
    frame: held.frame,
    min: [held.bounds.min[0], accessScope.min[1], held.bounds.min[1]],
    max: [held.bounds.max[0], accessScope.max[1], held.bounds.max[1]],
  };
  const plan = await measure(
    { view, head: { ...head, timeline: origin.timeline, revision: origin.priorRevision } },
    scope,
    roles,
    installation,
    signal,
    observe,
    held.owner,
    ownerMap,
  );
  const offer = plan?.prepared.offers.find((r) => r.value.id === held.owner)?.value;
  if (
    plan &&
    offer &&
    actor.types.length === 1 &&
    actor.types[0] === offer.type &&
    plan.context.overlapsWater !== undefined &&
    (await accessWitness(plan, offer)) === held.witness
  )
    return { plan, offer, wet: plan.context.overlapsWater };
  return undefined;
}
