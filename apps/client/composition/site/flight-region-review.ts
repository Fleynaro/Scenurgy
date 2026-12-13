import type { Vec3 } from "@scenurgy/contracts";
import type { Cell } from "@scenurgy/settlement-pack";
import { centeredSiteClaimChart } from "@scenurgy/settlement-pack/frontier";
import {
  includesDiscoveryCell,
  regionalSettlementCapability,
  siteDiscoveryPartition,
} from "@scenurgy/settlement-pack/regional-discovery";
import {
  regionAtSiteCamera,
  restoreSite,
  siteFrame,
  supportsRegionalContinuation,
  type SiteInstallation,
} from "@scenurgy/settlement-pack/specialists";
import type { WorldJournal } from "@scenurgy/world";
import { reopenCompanionRoot } from "./companion-read";
import { selectRegionalSettlement, type RegionalSelectionServices } from "./regional-selection";

/** Nothing in the flight result carries a reservation or writer receipt. */
export type FlightRegionReview =
  | { readonly kind: "NeedsInput" }
  | { readonly kind: "Refused"; readonly reason: string; readonly region?: Cell }
  | {
      readonly kind: "Qualified";
      readonly region: Cell;
      /** Original authored type, not the selected provider or a guessed dwelling. */
      readonly type: string;
      readonly provider: string;
      readonly planned: number;
      readonly measured: number;
    };

/** @param journal - Exact current root, never a view-owned mutable copy.
 * @param kit - Independently installed edition. @param eye - One logical camera sample.
 * @param services - Lazy observer borrow from the same bounded normal Site pool.
 * @param signal - Current flight session and explicit attempt lifetime.
 * @returns Read-only evidence of one permitted nearby pair, or an honest refusal.
 * No view depth, new command, camera advance, active G stream, or future write is implied. */
export async function reviewSavedFlightRegion(
  journal: WorldJournal,
  kit: SiteInstallation,
  eye: Vec3,
  services: () => RegionalSelectionServices,
  signal: AbortSignal,
): Promise<FlightRegionReview> {
  const { head, view } = journal.snapshot();
  const frozenEye: Vec3 = [eye[0], eye[1], eye[2]];
  const current = () => !signal.aborted && journal.head() === head && journal.read() === view;
  signal.throwIfAborted();
  if (head.catalog !== kit.metadata.lock) return { kind: "Refused", reason: "InvalidSource" };
  if (!supportsRegionalContinuation(kit.metadata)) return { kind: "NeedsInput" };
  // The normal reader verifies the source's commands and actual original
  // resident against the journal. Merely holding a previous UI result is stale.
  let source: Awaited<ReturnType<typeof restoreSite>>, reader: WorldJournal;
  try {
    // Continue is a read-only archive fork. Borrow its authenticated parent
    // prefix privately (the existing 16-row companion contract), never pass
    // this transient reader to a hold or publication API.
    const original = head.parent ? reopenCompanionRoot(journal) : journal;
    if (!original) return { kind: "Refused", reason: "InvalidSource" };
    reader = original;
    source = await restoreSite(reader, undefined, kit);
  } catch (error) {
    signal.throwIfAborted();
    if (error instanceof Error)
      return { kind: "Refused", reason: current() ? "InvalidSource" : "Stale" };
    throw error;
  }
  signal.throwIfAborted();
  if (!current()) return { kind: "Refused", reason: "Stale" };
  const { continuation } = source;
  if (!continuation) return { kind: "NeedsInput" };
  const chart = centeredSiteClaimChart(source.plan);
  const address = chart && regionAtSiteCamera(chart, frozenEye);
  if (!address || !includesDiscoveryCell(continuation.regions, address))
    return { kind: "Refused", reason: "Scope", ...(address && { region: address }) };
  const { demand, retaining, pavementWidthMm } = continuation;
  const pending = await selectRegionalSettlement(
    reader,
    kit,
    {
      demand: { ...demand, style: source.request.style },
      pavementWidthMm,
      ...(retaining && { retaining }),
      discovery: {
        world: head.world,
        frame: siteFrame,
        catalog: head.catalog,
        seed: head.seed,
        partition: siteDiscoveryPartition,
        capability: regionalSettlementCapability,
        mode: "discover",
        regions: continuation.regions,
        // Existing closed terrain fields and reservations stay in the authenticated
        // source; the flight cannot insert another synthetic vacancy mask.
        blocked: [],
        maxSamples: 1024,
        maxPages: 4,
        maxBytes: 3 * 1024 * 1024,
      },
    },
    address,
    services(),
    signal,
  );
  signal.throwIfAborted();
  if (!current()) return { kind: "Refused", reason: "Stale" };
  if (pending.kind !== "Qualified")
    return { kind: "Refused", reason: pending.reason, region: address };
  return {
    kind: "Qualified",
    region: address,
    type: demand.type,
    provider: pending.venue.provider,
    planned: pending.plannedPlots,
    measured: pending.measuredVenues,
  };
}
