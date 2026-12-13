import { freezeData } from "@scenurgy/contracts";
import {
  regionalSettlementCapability,
  siteDiscoveryPartition,
} from "@scenurgy/settlement-pack/regional-discovery";
import {
  selectSiteRegionalContinuation,
  type SiteInstallation,
} from "@scenurgy/settlement-pack/specialists";
import type { WorldJournal } from "@scenurgy/world";
import {
  inspectScopedNativeSettlement,
  type RegionalSelectionServices,
} from "./regional-selection";
import { readRegionalWindowSource, type SignedRegionalWindowPlan } from "./regional-window";

const version = "site:regional-window-native/v1";
/** Prepare one exact edge from an original bounded read using the installed
 * real regional pavement, terrain and lot solvers. The dry station picked by
 * the sparse planner remains advisory. If a concrete transverse station is
 * requested, match it exactly or refuse. Nothing becomes authorable. */
export async function measureRegionalWindowCandidate(
  world: WorldJournal,
  kit: SiteInstallation,
  plan: SignedRegionalWindowPlan,
  edgeId: string,
  services: RegionalSelectionServices,
  signal: AbortSignal,
  transverseStation?: number,
) {
  signal.throwIfAborted();
  const source = readRegionalWindowSource(world, kit, plan);
  if (!source) return { kind: "Refused", reason: "Stale" } as const;
  const row = plan.plan.find(({ id }) => id === edgeId);
  if (!row || row.kind !== "Opportunity")
    return { kind: "Refused", reason: "NoOpportunity" } as const;
  const edge = [row.edge.lower, row.edge.upper] as const;
  const authorized = selectSiteRegionalContinuation(source.typed, edge);
  if (authorized.kind !== "Selected" || authorized.id !== row.clause)
    return { kind: "Refused", reason: "Scope" } as const;
  const want = authorized.policy;
  const native = await inspectScopedNativeSettlement(
    world,
    kit,
    {
      demand: { ...want.demand, style: source.style },
      pavementWidthMm: want.pavementWidthMm,
      ...(want.retaining && { retaining: want.retaining }),
      discovery: {
        ...authorized.origin,
        partition: siteDiscoveryPartition,
        capability: regionalSettlementCapability,
        mode: "discover",
        regions: want.regions,
        blocked: [],
        maxSamples: 1024,
        maxPages: 4,
        maxBytes: 3 * 1024 * 1024,
      },
    },
    {
      edge,
      cutMm: row.cutMm,
      terrain: plan.source.recipe,
      witness: row.digest,
      current: source.current,
      ...(transverseStation !== undefined && { transverseStation }),
    },
    services,
    signal,
  );
  signal.throwIfAborted();
  if (!source.current()) return { kind: "Refused", reason: "Stale" } as const;
  if (native.kind !== "Qualified") return native;
  if (!native.window || native.window.observation !== row.digest)
    return { kind: "Unresolved", reason: "IncompleteContext" } as const;
  return freezeData({
    kind: "NativeWindowCandidate" as const,
    version,
    edge: row.id,
    clause: row.clause,
    observation: row.stations,
    native,
    crossing: native.window.crossing,
  });
}
