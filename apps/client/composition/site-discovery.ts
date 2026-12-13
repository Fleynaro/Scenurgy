import type { WorldJournal } from "@scenurgy/world";
import { siteRoot } from "@scenurgy/settlement-pack";
import { restoreSite, siteFrame } from "@scenurgy/settlement-pack/specialists";
import { planSiteFrontier } from "@scenurgy/settlement-pack/frontier";
import {
  captureSettlementDemand,
  planRegionalDiscoveryScope,
  regionalCrossingCapability,
  regionalSettlementCapability,
  trialRegionalCrossing,
  trialRegionalSettlement,
  verifyRegionalSettlement,
  type DiscoveryEdgeInput,
  type RegionalCrossingDemand,
  type RegionalCrossingTrial,
  type RegionalDiscoveryPolicy,
  type RegionalSettlementDemand,
  type RegionalSettlementTrial,
} from "@scenurgy/settlement-pack/regional-discovery";
import { siteForLock } from "./site-installation";

/** Reopen one exact retained terrain carrier and bounded policy. Neither a
 * camera visit nor the omission of a plot means the exterior is vacant. */
async function openDiscovery(
  journal: WorldJournal,
  policy: RegionalDiscoveryPolicy,
  edge: DiscoveryEdgeInput,
  capability: string,
  signal: AbortSignal,
) {
  signal.throwIfAborted();
  const { head, view } = journal.snapshot();
  const scope = planRegionalDiscoveryScope(
    policy,
    { world: head.world, frame: siteFrame, catalog: head.catalog, seed: head.seed },
    capability,
    edge,
  );
  if (scope.kind !== "Scoped") return scope;
  const current = () => journal.head() === head && journal.read() === view;
  const kit = await siteForLock(head.catalog);
  signal.throwIfAborted();
  if (!current()) return { kind: "Refused", reason: "Stale" } as const;
  const { assets, reservations } = view.occupancy(siteFrame, 100);
  const roots = view.byType(siteRoot, undefined, 2);
  const [carrier] = assets;
  // This first profile has no independent proof of unowned exterior when
  // other placements or reservations are present. Refuse; don't ignore them.
  if (
    assets.length !== 1 ||
    reservations.length ||
    roots.length !== 1 ||
    roots[0]?.id !== carrier?.owner ||
    !carrier
  )
    return { kind: "Refused", reason: "InvalidSource" } as const;
  const { request, plan } = await restoreSite(journal, undefined, kit);
  signal.throwIfAborted();
  if (!current()) return { kind: "Refused", reason: "Stale" } as const;
  const source = planSiteFrontier(request, plan, kit.stock, kit);
  if (source.kind !== "Planned") return { kind: "Refused", reason: "InvalidSource" } as const;
  return {
    kind: "Opened",
    scope,
    kit,
    source,
    sourceDigest: carrier.recipe.digest,
    current,
  } as const;
}

/** Embedded/headless reference to the detached crossing planner. The player
 * runs the same crossing planner in Site compute after explicit scoped review.
 * @param journal - Current World. @param policy - Declared limited read scope.
 * @param edge - Requested adjacent region pair. @param demand - Exact entry and grade.
 * @param signal - Proposed trial lifetime. @returns Checked standalone trial. */
export async function proposeSiteDiscovery(
  journal: WorldJournal,
  policy: RegionalDiscoveryPolicy,
  edge: DiscoveryEdgeInput,
  demand: RegionalCrossingDemand,
  signal: AbortSignal,
): Promise<RegionalCrossingTrial> {
  const input = {
    entrance: [demand.entrance[0], demand.entrance[1]] as const,
    ...(demand.gradePermille !== undefined && { gradePermille: demand.gradePermille }),
  };
  const opening = await openDiscovery(journal, policy, edge, regionalCrossingCapability, signal);
  if (opening.kind !== "Opened") return opening;
  const { scope, source, sourceDigest, current } = opening;
  const result = await trialRegionalCrossing(scope, source, sourceDigest, input, signal);
  return current() ? result : { kind: "Refused", reason: "Stale" };
}

/** Read-only recipient for a broad, explicit settlement discovery policy.
 * @param journal - Current World. @param policy - Independent scope, never supplied by a camera.
 * @param edge - One requested adjacent pair. @param demand - Usage and count, no placements.
 * @param signal - Trial lifetime. @returns A checked candidate only; no writing or resident authority. */
export async function proposeSettlementDiscovery(
  journal: WorldJournal,
  policy: RegionalDiscoveryPolicy,
  edge: DiscoveryEdgeInput,
  demand: RegionalSettlementDemand,
  signal: AbortSignal,
): Promise<RegionalSettlementTrial> {
  signal.throwIfAborted();
  const input = captureSettlementDemand(demand);
  if (!input) return { kind: "Refused", reason: "Scope" };
  const opening = await openDiscovery(journal, policy, edge, regionalSettlementCapability, signal);
  if (opening.kind !== "Opened") return opening;
  const { scope, source, kit, sourceDigest, current } = opening;
  const result = await trialRegionalSettlement(scope, source, kit, sourceDigest, input, signal);
  if (!current()) return { kind: "Refused", reason: "Stale" };
  if (
    result.kind === "Proposed" &&
    !(await verifyRegionalSettlement(scope, source, kit, sourceDigest, input, result, signal))
  )
    return { kind: "Unresolved", reason: "NoCheckedAlternative", terrain: result.terrain };
  return current() ? result : { kind: "Refused", reason: "Stale" };
}
