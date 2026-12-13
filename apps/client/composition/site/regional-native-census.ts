import {
  canonicalJson,
  ContractFault,
  freezeData,
  planarOverlaps,
  planarTicks,
  type DurableId,
} from "@scenurgy/contracts";
import { latticeBounds } from "@scenurgy/generation";
import { centeredSiteClaimChart } from "@scenurgy/settlement-pack/frontier";
import {
  planRegionalDiscoveryScope,
  regionalSettlementCapability,
  type DiscoveryEdgeInput,
} from "@scenurgy/settlement-pack/regional-discovery";
import {
  selectSiteRegionalContinuation,
  type SiteInstallation,
} from "@scenurgy/settlement-pack/specialists";
import type { WorldJournal } from "@scenurgy/world";
import { readRegionalSettlementSource, type RegionalScopedResident } from "../settlement-hold";
import type { RegionalBearingServices } from "./regional-bearing";
import { restoreRegionalRaisedPair } from "./regional-pair";
import { readScopedRegionalLedger } from "./regional-release-ledger";
import type { RegionalSelectionPolicy } from "./regional-selection";
import { exactNativeWindowPolicy } from "./regional-window-hold";

const incomplete = { kind: "Unresolved", reason: "IncompleteContext" } as const;
const stale = { kind: "Unresolved", reason: "Stale" } as const;
const overlaps = { kind: "Refused", reason: "OverlapsPriorReservation" } as const;
const same = (a: unknown, b: unknown) => canonicalJson(a ?? null) === canonicalJson(b ?? null);

type SignedSource = Extract<
  Awaited<ReturnType<typeof readRegionalSettlementSource>>,
  { readonly kind: "Source" }
>;

/** A single native observation, never a retained capability or write approval. */
export interface ScopedRegionalNativeCensus {
  readonly kind: "ScopedRegionalNativeCensus";
  readonly terrain: DurableId;
  readonly carried: readonly {
    readonly hold: DurableId;
    readonly road: DurableId;
    readonly dwelling: DurableId;
    readonly pageKeys: readonly string[];
    readonly pavement: string;
    readonly building: string;
    readonly witness: string;
  }[];
}

const issued = new WeakMap<
  ScopedRegionalNativeCensus,
  {
    readonly journal: WorldJournal;
    readonly kit: SiteInstallation;
    readonly source: SignedSource;
    readonly residents: readonly RegionalScopedResident[];
    readonly occupied: readonly ReturnType<typeof planarTicks>[];
    readonly current: () => boolean;
  }
>();

/** @param journal - Exact active or recovered root (no live writer required).
 * @param kit - Installed original edition with both native receivers.
 * @param services - Existing shared Worker services; never a second pool.
 * @param signal - Read lifetime. @returns Current independently measured
 * native custody of the named carried pairs, not simply a debit count.
 * No physical arrays escape this bounded transaction; any unverified body,
 * incomplete source or broken ownership ledger refuses the entire census. */
export async function inspectScopedRegionalNativeCensus(
  journal: WorldJournal,
  kit: SiteInstallation,
  services: RegionalBearingServices,
  signal: AbortSignal,
) {
  const before = journal.snapshot(),
    { head, view } = before;
  const current = () => !signal.aborted && journal.head() === head && journal.read() === view;
  signal.throwIfAborted();
  // This stage does not itself reopen an inherited root or complete an
  // unbuilt old grant. A distinct later reader may support those lifetimes.
  if (head.parent) return incomplete;
  const ledger = await readScopedRegionalLedger(journal, kit, signal);
  if (!current()) return stale;
  if (ledger.kind !== "Counted") return ledger;
  const retained = ledger.entries.filter((entry) => entry.kind === "Built");
  if (!retained.length || retained.length !== ledger.entries.length) return incomplete;

  const residents: RegionalScopedResident[] = [];
  const carried: ScopedRegionalNativeCensus["carried"][number][] = [];
  const holds = new Set<DurableId>(),
    owners = new Set<DurableId>();
  let terrain: DurableId | undefined;
  for (const row of retained) {
    const pair = await restoreRegionalRaisedPair(journal, kit, row.dwelling, services, signal);
    if (!current()) return stale;
    const road = view.asset(row.road),
      dwelling = view.asset(row.dwelling);
    if (
      !pair ||
      !pair.native.retaining ||
      !pair.levels ||
      !road ||
      !dwelling ||
      holds.has(row.hold) ||
      owners.has(row.road) ||
      owners.has(row.dwelling) ||
      (terrain !== undefined && pair.witness.owner !== terrain) ||
      !same(road, pair.asset) ||
      !same(dwelling, pair.dwelling.asset) ||
      pair.used.obligation !== row.hold ||
      pair.dwelling.used.obligation !== row.hold ||
      !same(view.reservationUse(row.road), pair.used) ||
      !same(view.reservationUse(row.dwelling), pair.dwelling.used) ||
      pair.display.claims.some((claim) => !same(view.reservation(claim.id), claim))
    )
      return incomplete;
    terrain = pair.witness.owner;
    holds.add(row.hold);
    owners.add(row.road).add(row.dwelling);
    residents.push({ asset: road, hold: row.hold }, { asset: dwelling, hold: row.hold });
    carried.push({
      hold: row.hold,
      road: row.road,
      dwelling: row.dwelling,
      pageKeys: pair.display.pages.map(({ cell }) => cell.join(":")),
      pavement: road.recipe.digest,
      building: dwelling.recipe.digest,
      witness: pair.witness.digest,
    });
  }
  // The common Site lender checks that the complete current resident set
  // is this exact authenticated set and independently reopens the same Site.
  const source = await readRegionalSettlementSource(journal, kit, before, signal, {
    scoped: residents,
  });
  if (!current()) return stale;
  if (source.kind !== "Source" || !terrain || source.carrier.owner !== terrain) return incomplete;
  const report = freezeData({ kind: "ScopedRegionalNativeCensus" as const, terrain, carried });
  issued.set(report, {
    journal,
    kit,
    source,
    residents,
    current,
    // The original unused held land also remains protected. Membership in
    // the census is not authority to reuse a body or overlap its old hold.
    occupied: source.reservations.map(({ bounds }) => planarTicks(bounds, "")),
  });
  return report;
}

/** @param journal - Original receiver World. @param kit - Original installed
 * reader. @param census - Exact unmodified live observation.
 * @param edge - New canonical incident edge, in either input order.
 * @param policy - Candidate's own exact typed context.
 * @returns A same-snapshot signed ground loan only for a disjoint full region.
 * An old body or a previously authorized range cannot become vacancy. */
export function readScopedCensusSource(
  journal: WorldJournal,
  kit: SiteInstallation,
  census: ScopedRegionalNativeCensus,
  edge: DiscoveryEdgeInput,
  policy: RegionalSelectionPolicy,
) {
  const found = issued.get(census);
  if (!found || found.journal !== journal || found.kit !== kit || !found.current()) return stale;
  const charter = found.source.continuationPolicies;
  if (!charter) return incomplete;
  const selected = selectSiteRegionalContinuation(charter, edge);
  if (selected.kind !== "Selected") return selected;
  if (!same(policy, exactNativeWindowPolicy(selected, found.source.source.plan.style)))
    return incomplete;
  const scope = planRegionalDiscoveryScope(
    policy.discovery,
    selected.origin,
    regionalSettlementCapability,
    edge,
  );
  const chart = centeredSiteClaimChart(found.source.source.plan);
  if (!chart || scope.kind !== "Scoped") return incomplete;
  try {
    const proposed = planarTicks(
      latticeBounds(
        scope.bounds.min,
        scope.bounds.end,
        found.source.source.plan.cellSize,
        chart.originMm,
      ),
      "",
    );
    if (found.occupied.some((prior) => planarOverlaps(prior, proposed))) return overlaps;
  } catch (error) {
    if (error instanceof ContractFault || error instanceof RangeError) return incomplete;
    throw error;
  }
  return {
    kind: "Ground" as const,
    source: found.source,
    residents: found.residents,
    current: found.current,
  };
}
