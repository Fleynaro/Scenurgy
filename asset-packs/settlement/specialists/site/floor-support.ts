import { canonicalJson, type DurableId } from "@scenurgy/contracts";
import {
  placedFloorSource,
  sealPlacedFloor,
  type FloorEvidence,
  type GenerationSnapshot,
  type PlacedFloorDemand,
  type PlacedFloorLease,
} from "@scenurgy/generation";
import type { AssetBinding, WorldJournal } from "@scenurgy/world";
import { hasFrontage } from "../../builders/site/frontage";
import { stockExtents, type StockObservation } from "../../builders/site/stock";
import type { SiteBounds, SiteDetail, SitePoint } from "../../builders/site/stream";
import { supportRelation } from "../../semantics/site-stock";
import { sitePose } from "../../site/contact";
import type { CheckedSite } from "./history";
import { siteContext } from "./catalog";
import type { SiteInstallation } from "./installation";
import { owner } from "./planning";

/** Trusted read rights for one retained local room with an existing service proof. */
export interface SiteFloorDemand extends PlacedFloorDemand {
  /** The already verified direct dependent authorizing this scalar service floor.
   * A nearby compatible furnishing or a matching slot name cannot stand in. */
  readonly served: DurableId;
}

/** No new site fact or asset is created by an observation. */
interface UnprovedFloor {
  readonly kind: "Unresolved";
  readonly reason: "Unsupported" | "RejectedAssignment" | "IncompleteContext";
}
export type SiteFloorRead =
  | { readonly kind: "Witness"; readonly value: PlacedFloorLease }
  | UnprovedFloor;

/** @param reason - Why this exact read has no witness. @returns A classified non-authority. */
const unresolved = (reason: UnprovedFloor["reason"]): UnprovedFloor => ({
  kind: "Unresolved",
  reason,
});

export type ProvedSiteFloor =
  | { readonly kind: "Witness"; readonly floor: FloorEvidence; readonly headroom: number }
  | UnprovedFloor;

/**
 * Discover the placed producer's already verified scalar bearing contract.
 * The caller owns an authentic checked Site result. A loose nearby object or
 * a matching part label alone cannot nominate the supporting floor.
 * @param checked - Original Site plan and positively verified directed edges.
 * @param installation - Exact registry defining the underlying service contacts.
 * @param binding - Retained immutable producer binding in the captured frame.
 * @param recipient - Independently authorized fresh or retained receiving role.
 * @param scope - Authorized surrounding volume, not a derived extra World scope.
 * @returns One verified native selector; competing floor meanings stay unresolved.
 */
export function siteFloorForReceiver(
  checked: Pick<CheckedSite, "plan" | "edges">,
  installation: SiteInstallation,
  binding: AssetBinding,
  recipient: DurableId,
  scope: SiteFloorDemand["scope"],
): SiteFloorDemand | undefined {
  if (binding.frame !== scope.frame || binding.owner === recipient) return;
  const host = checked.plan.placed.find((p) => owner(p.id) === binding.owner);
  if (!host || host.bay || host.joint) return;
  const dependentIds = new Set(
    checked.edges.flatMap((edge) =>
      edge.from === binding.owner && edge.relation === supportRelation ? [edge.to] : [],
    ),
  );
  let exact:
    | { readonly surface: string; readonly policy: string; readonly served: DurableId }
    | undefined;
  for (const member of checked.plan.placed) {
    const id = owner(member.id);
    if (!dependentIds.has(id) || member.bay?.owner !== host.id || member.socket) continue;
    const bay = member.bay;
    const contact = installation.stock.policy.contacts.find(
      (entry) => entry.parent === bay.parent && entry.dependency === bay.dependency,
    )?.interior;
    if (!contact || contact.scope) continue;
    const policy = canonicalJson(contact);
    if (exact && exact.policy !== policy) return;
    if (!exact || id < exact.served) exact = { surface: contact.surface, policy, served: id };
  }
  if (!exact) return;
  return {
    recipient,
    source: placedFloorSource(binding, exact.surface),
    served: exact.served,
    scope,
  };
}

/** @param points - Exact local winding submitted to the existing native mesh sink.
 * @returns Bounds of one complete upward quad, not the bounds of a fan, hole, roof
 * slope or concave shape. Its two triangulated halves must both face +Y. */
function planar(points: readonly SitePoint[]): SiteBounds | undefined {
  const [a, b, c, d] = points;
  if (!a || !b || !c || !d || points.length !== 4) return;
  const x0 = Math.min(a[0], c[0]),
    x1 = Math.max(a[0], c[0]),
    z0 = Math.min(a[2], c[2]),
    z1 = Math.max(a[2], c[2]);
  const turn = (p: SitePoint, q: SitePoint) =>
    (p[2] - a[2]) * (q[0] - a[0]) - (p[0] - a[0]) * (q[2] - a[2]);
  if (
    !(x0 < x1 && z0 < z1 && turn(b, c) > 0 && turn(c, d) > 0) ||
    !points.every(
      (p) => p[1] === a[1] && (p[0] === x0 || p[0] === x1) && (p[2] === z0 || p[2] === z1),
    ) ||
    (b[0] === d[0] && b[2] === d[2])
  )
    return;
  return { min: [x0, a[1], z0], max: [x1, a[1], z1] };
}

/** @param body - The independently checked lot's actual pose in World survey metres.
 * @param p - One concrete native quad corner. @returns The inertial survey XZ coordinates.
 * Site draw vertices subtract the view's centre separately. That cosmetic offset must
 * never enter the durable read or otherwise the same building lands in two different frames. */
function frameCorner(body: ReturnType<typeof sitePose>, p: SitePoint): readonly [number, number] {
  const [a, , b] = p;
  switch (body.turn) {
    case 0:
      return [body.x + a, body.z + b];
    case 1:
      return [body.x + b, body.z - a];
    case 2:
      return [body.x - a, body.z - b];
    case 3:
      return [body.x - b, body.z + a];
  }
}

/**
 * Read one actual donor's native panels after ordinary independent Site verification.
 * The maximum connected verification envelope alone is insufficient: use the
 * same constructor phase as final delivery. Only the requested owner is revisited;
 * this never builds a second landscape or consumes a nested worker.
 * @param checked - Original Site already joined to its exact durable bindings.
 * @param installation - Authoritative stock rows and service policies at this catalog.
 * @param demand - Trusted read selection, never claimed by an asset or Director.
 * @param signal - Optional reader cancellation. This historical geometry measurement grants no lease.
 * @param spend - Optional shared native clearance work account, not reset for either tier.
 * @returns Native support in both tiers or a classified refusal. Accumulator size
 * is constant and the existing per-owner stock face limits still apply.
 */
export function proveSiteFloor(
  checked: CheckedSite,
  installation: SiteInstallation,
  demand: SiteFloorDemand,
  signal?: AbortSignal,
  spend?: () => void,
): ProvedSiteFloor {
  signal?.throwIfAborted();
  const { stock } = installation;
  const source = checked.assets.find((asset) => asset.owner === demand.source.owner);
  const host = checked.plan.placed.find((p) => owner(p.id) === source?.owner);
  const dependent = checked.plan.placed.find((p) => owner(p.id) === demand.served);
  const bay = dependent?.bay;
  if (
    !source ||
    !host ||
    !bay ||
    host.bay ||
    host.joint ||
    dependent.socket ||
    bay.owner !== host.id ||
    !checked.edges.some(
      (edge) =>
        edge.relation === supportRelation &&
        edge.from === source.owner &&
        edge.to === demand.served,
    ) ||
    source.frame !== demand.scope.frame ||
    canonicalJson(placedFloorSource(source, demand.source.surface)) !== canonicalJson(demand.source)
  )
    return unresolved("RejectedAssignment");
  const row = stock.form(host.form);
  const contact = stock.policy.contacts.find(
    (c) => c.parent === bay.parent && c.dependency === bay.dependency,
  )?.interior;
  if (!row?.verify || !contact || contact.scope !== undefined) return unresolved("Unsupported");
  if (contact.surface !== demand.source.surface) return unresolved("RejectedAssignment");
  const pose = sitePose(host, checked.plan.cellSize);
  const connected = hasFrontage(host, checked.plan);
  const planes = new Map<SiteDetail, SiteBounds>();
  const status = { missing: false, rejected: false };
  const inspect: StockObservation = (part, points, tier, _material, approach, _optical, solid) => {
    if (part !== contact.surface) return;
    if (solid === undefined) {
      status.missing = true;
      return;
    }
    const panel = Object.is(solid, true) && planar(points);
    // Even if two coincident panels could give the same bounds they are
    // not the single pinned slot promised by this rectangular read contract.
    if (!panel || approach || planes.has(tier)) status.rejected = true;
    else planes.set(tier, panel);
  };
  let observed = 0;
  const readback = stockExtents(
    host,
    checked.plan.cellSize,
    checked.plan.seed,
    spend ??
      (signal &&
        (() => {
          // Cooperate with the read lease without branching on every vertex.
          if ((observed++ & 255) === 0) signal.throwIfAborted();
        })),
    stock,
    Object.assign(inspect, { slotDetail: "both" as const }),
    false,
    undefined,
    connected ? undefined : "without-frontage",
  );
  signal?.throwIfAborted();
  if (!readback) return unresolved("IncompleteContext");
  const near = planes.get("near"),
    far = planes.get("far");
  if (status.rejected) return unresolved("RejectedAssignment");
  if (status.missing || !near || !far) return unresolved("IncompleteContext");
  if (near.min[1] !== far.min[1]) return unresolved("RejectedAssignment");
  // The two streams may differ at their outer boundary. Their intersection
  // (inside each provider's existing clearance margin) is really load-bearing
  // in both; do not use the AABB of the union or round a seam outward.
  const low: SitePoint = [
    Math.max(near.min[0], far.min[0]) + contact.margin,
    near.min[1],
    Math.max(near.min[2], far.min[2]) + contact.margin,
  ];
  const high: SitePoint = [
    Math.min(near.max[0], far.max[0]) - contact.margin,
    far.max[1],
    Math.min(near.max[2], far.max[2]) - contact.margin,
  ];
  if (!(low[0] < high[0] && low[2] < high[2])) return unresolved("RejectedAssignment");
  const [ax, az] = frameCorner(pose, low),
    [bx, bz] = frameCorner(pose, high),
    { min, max } = demand.scope;
  if (
    !(Math.min(ax, bx) <= min[0] && min[0] < max[0] && max[0] <= Math.max(ax, bx)) ||
    !(Math.min(az, bz) <= min[2] && min[2] < max[2] && max[2] <= Math.max(az, bz))
  )
    return unresolved("RejectedAssignment");
  const height = host.y + low[1];
  if (!(min[1] <= height && height < max[1])) return unresolved("RejectedAssignment");
  return {
    kind: "Witness",
    floor: { frame: demand.scope.frame, height, min: [min[0], min[2]], max: [max[0], max[2]] },
    headroom: contact.headroom,
  };
}

/** @param checked - Verified Site with pinned bindings. @param installation - Its original catalog.
 * @param demand - Exact owned shape. @param journal - Active source owner.
 * @param snapshot - The already checked current view. @param signal - Attempt lifetime.
 * @returns Live floor lease only if the same geometry is still owned by that view. */
export function measureSiteFloor(
  checked: CheckedSite,
  installation: SiteInstallation,
  demand: SiteFloorDemand,
  journal: WorldJournal,
  snapshot: GenerationSnapshot,
  signal?: AbortSignal,
): SiteFloorRead {
  const plane = proveSiteFloor(checked, installation, demand, signal);
  if (plane.kind !== "Witness") return plane;
  const support = sealPlacedFloor(
    journal,
    snapshot,
    { metadata: installation.metadata, context: siteContext },
    demand,
    plane.floor.height,
  );
  return support ? { kind: "Witness", value: support } : unresolved("IncompleteContext");
}
