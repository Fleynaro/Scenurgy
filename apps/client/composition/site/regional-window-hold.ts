import { canonicalJson } from "@scenurgy/contracts";
import type { SiteFrontier } from "@scenurgy/settlement-pack/frontier";
import {
  captureSettlementDemand,
  planRegionalDiscoveryScope,
  regionalSettlementCapability,
  siteDiscoveryPartition,
  type DiscoveryScope,
  type RegionalSettlementDemand,
} from "@scenurgy/settlement-pack/regional-discovery";
import {
  selectSiteRegionalContinuation,
  type SiteRegionalContinuationPolicies,
} from "@scenurgy/settlement-pack/specialists";
import {
  captureRegionalWindows,
  planRegionalWindowField,
  regionalWindowLimits,
} from "../../compute/site/regional-window-plan";
import type { RegionalSelectionPolicy } from "./regional-selection";
import type { RetainedRegionalPairProfile } from "./regional-pair-profile";
import type { ScopedWindowHoldWitness } from "./regional-window-write-contract";

type Clause = Extract<ReturnType<typeof selectSiteRegionalContinuation>, { kind: "Selected" }>;
export function exactNativeWindowPolicy(
  selected: Clause,
  style: SiteFrontier["plan"]["style"],
): RegionalSelectionPolicy {
  const want = selected.policy;
  return {
    demand: { ...want.demand, style },
    pavementWidthMm: want.pavementWidthMm,
    ...(want.retaining && { retaining: want.retaining }),
    discovery: {
      ...selected.origin,
      partition: siteDiscoveryPartition,
      capability: regionalSettlementCapability,
      mode: "discover",
      regions: want.regions,
      blocked: [],
      maxSamples: 1024,
      maxPages: 4,
      maxBytes: 3 * 1024 * 1024,
    },
  };
}

/** Recover the exact sparse row and typed scope, independent of any live
 * host brand, from the immutable originally signed terrain and Director.
 * One canonical incident unit is enough; no other held region is scanned. */
export async function matchScopedWindowHold(
  witness: ScopedWindowHoldWitness,
  field: SiteFrontier,
  sourceRecipe: string,
  policies: SiteRegionalContinuationPolicies | undefined,
  scope: DiscoveryScope,
  input: RegionalSettlementDemand,
  profile: RetainedRegionalPairProfile,
  signal: AbortSignal,
) {
  if (!policies) return false;
  if (
    witness.repeat &&
    (!policies.releaseBudget ||
      policies.releaseBudget.id !== witness.repeat.allowance ||
      policies.releaseBudget.maxEdges !== witness.repeat.maxEdges)
  )
    return false;
  const edge = [scope.edge.lower, scope.edge.upper] as const;
  const exact = selectSiteRegionalContinuation(policies, edge);
  if (exact.kind !== "Selected" || exact.id !== witness.clause || !exact.policy.retaining)
    return false;
  const policy = exactNativeWindowPolicy(exact, field.plan.style);
  const expected = planRegionalDiscoveryScope(
    policy.discovery,
    exact.origin,
    regionalSettlementCapability,
    edge,
  );
  if (
    expected.kind !== "Scoped" ||
    canonicalJson(expected) !== canonicalJson(scope) ||
    canonicalJson(captureSettlementDemand(policy.demand) ?? null) !== canonicalJson(input) ||
    profile.widthMm !== policy.pavementWidthMm ||
    canonicalJson({ road: profile.road, lot: profile.lot }) !==
      canonicalJson(exact.policy.retaining)
  )
    return false;
  const [x, z] = scope.edge.lower;
  const captured = captureRegionalWindows(
    [{ min: [x, z], end: [x + 1, z + 1] }],
    regionalWindowLimits,
  );
  if (captured.kind !== "Captured") return false;
  const observed = await planRegionalWindowField(policies, field, sourceRecipe, captured, signal);
  if (observed.kind !== "PlanningOnly") return false;
  return observed.plan.some(
    (row) =>
      row.kind === "Opportunity" &&
      row.id === witness.edge &&
      row.digest === witness.observation &&
      canonicalJson(row.edge) === canonicalJson(scope.edge),
  );
}
