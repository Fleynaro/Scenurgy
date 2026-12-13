import {
  canonicalHash,
  canonicalJson,
  ContractFault,
  freezeData,
  planarOverlaps,
  planarTicks,
} from "@scenurgy/contracts";
import { latticeBounds, type GenerationSnapshot } from "@scenurgy/generation";
import type {
  DiscoveryEdgeInput,
  DiscoveryScope,
} from "@scenurgy/settlement-pack/regional-discovery";
import { restoreSite, type SiteInstallation } from "@scenurgy/settlement-pack/specialists";
import { centeredSiteClaimChart } from "@scenurgy/settlement-pack/frontier";
import {
  WorldFault,
  WorldJournal,
  type EventBatch,
  type WorldHistoryReader,
} from "@scenurgy/world";
import type { RegionalScopedResident } from "../settlement-hold";
import type { RegionalBearingServices } from "./regional-bearing";
import {
  inspectScopedRegionalNativeCensus,
  readScopedCensusSource,
  type ScopedRegionalNativeCensus,
} from "./regional-native-census";
import { restoreRegionalRaisedPair } from "./regional-pair";
import { readScopedRegionalLedger } from "./regional-release-ledger";
import { routeConnect } from "../transport/native-connect-contract";
import { houseRole } from "./regional-lot-binding";
import { retainedRegionalPairEdition } from "./regional-pair-profile";
import type { RegionalSelectionPolicy } from "./regional-selection";
import {
  hasScopedRepeatWrite,
  windowWriteHead,
  type ScopedRepeatWitness,
  type ScopedWindowHoldWitness,
} from "./regional-window-write-contract";

const stale = { kind: "Unresolved", reason: "Stale" } as const;
const incomplete = { kind: "Unresolved", reason: "IncompleteContext" } as const;
const quota = { kind: "Unresolved", reason: "ReleaseBudgetSpent" } as const;
const same = (a: unknown, b: unknown) => canonicalJson(a ?? null) === canonicalJson(b ?? null);

export interface ReviewedRepeat {
  readonly kind: "ReviewedRepeat";
  readonly witness: ScopedRepeatWitness;
  readonly residents: readonly RegionalScopedResident[];
  readonly census?: ScopedRegionalNativeCensus;
  readonly current: () => boolean;
}

/** @param journal - Exact author-owned root. @param kit - Distinct repeated
 * native edition. @param edge - New exact boundary. @param policy - Its
 * original signed role and limits. @param services - Existing Worker.
 * @param signal - Author's attempt. @returns The counted current prior
 * and independently measured disjoint source, never authorization itself. */
export async function reviewScopedRepeatBudget(
  journal: WorldJournal,
  kit: SiteInstallation,
  edge: DiscoveryEdgeInput,
  policy: RegionalSelectionPolicy,
  services: RegionalBearingServices,
  signal: AbortSignal,
): Promise<ReviewedRepeat | typeof incomplete | typeof stale | typeof quota> {
  const before = journal.snapshot();
  const current = () =>
    !signal.aborted && journal.head() === before.head && journal.read() === before.view;
  if (!hasScopedRepeatWrite(kit.metadata) || before.head.parent) return incomplete;
  const ledger = await readScopedRegionalLedger(journal, kit, signal);
  if (!current()) return stale;
  // First repeated deployment: at most two actual pairs. This bound is
  // not derived from semantic revisions; the authored allocation may be one.
  if (ledger.kind !== "Counted" || (ledger.maxEdges !== 1 && ledger.maxEdges !== 2))
    return incomplete;
  if (ledger.remaining === 0) return quota;
  const common = { allowance: ledger.author, maxEdges: ledger.maxEdges };
  if (!ledger.entries.length)
    return { kind: "ReviewedRepeat", witness: freezeData(common), residents: [], current };
  if (ledger.entries.length !== 1 || ledger.entries[0]?.kind !== "Built") return incomplete;
  const census = await inspectScopedRegionalNativeCensus(journal, kit, services, signal);
  if (!current()) return stale;
  if (census.kind !== "ScopedRegionalNativeCensus") return incomplete;
  const [first] = census.carried;
  if (!first || census.carried.length !== 1) return incomplete;
  const allowed = readScopedCensusSource(journal, kit, census, edge, policy);
  if (allowed.kind !== "Ground") return incomplete;
  const road = before.view.asset(first.road),
    dwelling = before.view.asset(first.dwelling);
  if (!road || !dwelling) return incomplete;
  const [roadBinding, dwellingBinding] = await Promise.all([
    canonicalHash(road),
    canonicalHash(dwelling),
  ]);
  if (!current()) return stale;
  return {
    kind: "ReviewedRepeat",
    witness: freezeData({
      ...common,
      prior: {
        hold: first.hold,
        road: first.road,
        dwelling: first.dwelling,
        roadBinding,
        dwellingBinding,
        witness: first.witness,
      },
    }),
    residents: allowed.residents,
    census,
    current,
  };
}

/** Opaque evidence for exactly the historical predecessor at this current
 * held or built snapshot. Archived bytes alone cannot occupy this map. */
export interface VerifiedScopedRepeatPrior {
  readonly kind: "VerifiedScopedRepeatPrior";
}
const proved = new WeakMap<
  VerifiedScopedRepeatPrior,
  {
    readonly journal: WorldHistoryReader;
    readonly kit: SiteInstallation;
    readonly before: GenerationSnapshot;
    readonly residents: readonly RegionalScopedResident[];
    readonly current: () => boolean;
  }
>();

/** @param journal - Real root reader or live World holding the next edge.
 * @param kit - Its exact repeated edition and native providers.
 * @param before - Current held/built view. @param held - Its real reservation publication.
 * @param approved - Retained, typed per-hold action whose prior must be independently checked.
 * @param scope - Current new edge reconstructed from the original charter.
 * @param services - Existing native support service. @param signal - Current lifetime.
 * @returns A checked prior only if the full previous pair and ranges still
 * identify this original World and do not touch the new two-region scope. */
export async function verifyScopedRepeatPrior(
  journal: WorldHistoryReader,
  kit: SiteInstallation,
  before: GenerationSnapshot,
  held: EventBatch,
  approved: ScopedWindowHoldWitness,
  scope: DiscoveryScope,
  services: RegionalBearingServices,
  signal: AbortSignal,
): Promise<VerifiedScopedRepeatPrior | undefined> {
  const { head, view } = before;
  const prior = approved.repeat?.prior;
  const current = () => !signal.aborted && journal.head() === head && journal.read() === view;
  signal.throwIfAborted();
  if (
    !current() ||
    !prior ||
    !hasScopedRepeatWrite(kit.metadata) ||
    !(journal instanceof WorldJournal)
  )
    return;
  let boundary;
  try {
    boundary = journal.readPublicationBoundary(held, "before", 16);
  } catch (error) {
    if (error instanceof WorldFault) return;
    throw error;
  }
  if (!boundary || !same(windowWriteHead(boundary.source.head()), approved.source)) return;
  const oldView = boundary.source.read();
  const road = view.asset(prior.road),
    dwelling = view.asset(prior.dwelling);
  const born = journal.birthBatch(prior.road);
  const evidence = born?.events.find(
    (event) =>
      event.kind === "Constraint.Append" &&
      event.constraint.data.edition === retainedRegionalPairEdition,
  );
  if (
    !road ||
    !dwelling ||
    !born ||
    !same(oldView.asset(prior.road), road) ||
    !same(oldView.asset(prior.dwelling), dwelling) ||
    !same(oldView.reservationUse(prior.road), view.reservationUse(prior.road)) ||
    !same(oldView.reservationUse(prior.dwelling), view.reservationUse(prior.dwelling)) ||
    born !== journal.birthBatch(prior.dwelling) ||
    !journal.admittedBatch(born) ||
    born.outcome.bindings[routeConnect.role] !== prior.road ||
    born.outcome.bindings[houseRole] !== prior.dwelling ||
    evidence?.kind !== "Constraint.Append" ||
    evidence.constraint.digest !== prior.witness ||
    evidence.constraint.data.hold !== prior.hold
  )
    return;
  const [roadBinding, dwellingBinding] = await Promise.all([
    canonicalHash(road),
    canonicalHash(dwelling),
  ]);
  if (!current() || roadBinding !== prior.roadBinding || dwellingBinding !== prior.dwellingBinding)
    return;
  // The façade only supplies historical queries. The original native
  // verifier reopens this earlier body's bearings, two tiers and bindings.
  const pair = await restoreRegionalRaisedPair(
    boundary.source,
    kit,
    prior.dwelling,
    services,
    signal,
  );
  if (
    !pair ||
    !current() ||
    pair.witness.digest !== prior.witness ||
    pair.asset.owner !== prior.road ||
    pair.dwelling.asset.owner !== prior.dwelling ||
    pair.used.obligation !== prior.hold ||
    pair.dwelling.used.obligation !== prior.hold ||
    !pair.native.retaining ||
    !pair.levels
  )
    return;
  const surface = view.asset(pair.witness.owner);
  if (
    !surface ||
    !same(surface, oldView.asset(pair.witness.owner)) ||
    !same(road, pair.asset) ||
    !same(dwelling, pair.dwelling.asset) ||
    view.entity(road.owner)?.status !== "live" ||
    view.entity(dwelling.owner)?.status !== "live" ||
    !same(view.reservationUse(road.owner), pair.used) ||
    !same(view.reservationUse(dwelling.owner), pair.dwelling.used) ||
    pair.display.claims.some((claim) => !same(view.reservation(claim.id), claim))
  )
    return;
  const original = await restoreSite(boundary.source, undefined, kit).catch(() => undefined);
  const chart = original && centeredSiteClaimChart(original.plan);
  // Keep old not-yet-consumed rectangles occupied, not just the two
  // footprints. The chart is taken from independently signed current Site.
  if (!chart || !current()) return;
  try {
    const next = planarTicks(
      latticeBounds(scope.bounds.min, scope.bounds.end, chart.pitchMm / 1000, chart.originMm),
      "",
    );
    if (pair.display.claims.some(({ bounds }) => planarOverlaps(next, planarTicks(bounds, ""))))
      return;
  } catch (error) {
    if (error instanceof ContractFault || error instanceof RangeError) return;
    throw error;
  }
  const proof = Object.freeze({ kind: "VerifiedScopedRepeatPrior" as const });
  proved.set(proof, {
    journal,
    kit,
    before,
    current,
    residents: [
      { asset: road, hold: prior.hold },
      { asset: dwelling, hold: prior.hold },
    ],
  });
  return proof;
}

/** Borrow only from this receiver's proven exact head, not a copied list. */
export function scopedRepeatResidents(
  journal: WorldHistoryReader,
  kit: SiteInstallation,
  before: GenerationSnapshot,
  prior: VerifiedScopedRepeatPrior,
) {
  const evidence = proved.get(prior);
  return evidence?.journal === journal &&
    evidence.kit === kit &&
    evidence.before.head === before.head &&
    evidence.before.view === before.view &&
    evidence.current()
    ? evidence.residents
    : undefined;
}
