import type { WorldJournal } from "@scenurgy/world";
import { siteRoot } from "@scenurgy/settlement-pack";
import { restoreSite, siteFrame } from "@scenurgy/settlement-pack/specialists";
import { planSiteFrontier } from "@scenurgy/settlement-pack/frontier";
import {
  planRegionalCrossingScope,
  regionalCrossingCapability,
  trialRegionalCrossing,
  type DiscoveryEdgeInput,
  type RegionalCrossingDemand,
  type RegionalCrossingTrial,
  type RegionalDiscoveryPolicy,
} from "@scenurgy/settlement-pack/regional-discovery";
import { siteForLock } from "./site-installation";

/** Explicit host planning call. Only a separate reviewed preview may invoke it
 * in the player; viewing, bookmark movement and command edits confer no access.
 * @param journal - Actual current World. @param policy - Host-selected narrow
 * policy, not a claim that this policy has been admitted to World history.
 * @param edge - Two candidate planning neighbours. @param demand - Exact entry
 * and optional tighter grade. @param signal - Proposed trial lifetime. */
export async function proposeSiteDiscovery(
  journal: WorldJournal,
  policy: RegionalDiscoveryPolicy,
  edge: DiscoveryEdgeInput,
  demand: RegionalCrossingDemand,
  signal: AbortSignal,
): Promise<RegionalCrossingTrial> {
  signal.throwIfAborted();
  const { head, view } = journal.snapshot();
  const scope = planRegionalCrossingScope(
    policy,
    {
      world: head.world,
      frame: siteFrame,
      catalog: head.catalog,
      seed: head.seed,
    },
    regionalCrossingCapability,
    edge,
  );
  if (scope.kind !== "Scoped") return scope;
  const input = {
    entrance: [demand.entrance[0], demand.entrance[1]] as const,
    ...(demand.gradePermille !== undefined && { gradePermille: demand.gradePermille }),
  };
  const current = () => journal.head() === head && journal.read() === view;
  const kit = await siteForLock(head.catalog);
  signal.throwIfAborted();
  if (!current()) return { kind: "Refused", reason: "Stale" };
  const { assets, reservations } = view.occupancy(siteFrame, 100);
  const [ground] = view.byType(siteRoot, undefined, 2);
  const [carrier] = assets;
  // This first profile has no independent proof of unowned exterior when
  // other placements or reservations are present. Refuse; don't ignore them.
  if (assets.length !== 1 || reservations.length || ground?.id !== carrier?.owner || !carrier)
    return { kind: "Refused", reason: "InvalidSource" };
  const { request, plan } = await restoreSite(journal, undefined, kit);
  signal.throwIfAborted();
  if (!current()) return { kind: "Refused", reason: "Stale" };
  const source = planSiteFrontier(request, plan, kit.stock, kit);
  if (source.kind !== "Planned") return { kind: "Refused", reason: "InvalidSource" };
  const result = await trialRegionalCrossing(scope, source, carrier.recipe.digest, input, signal);
  return current() ? result : { kind: "Refused", reason: "Stale" };
}
