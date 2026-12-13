import { freezeData, type Vec3 } from "@scenurgy/contracts";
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
import type { GenerationSnapshot } from "@scenurgy/generation";
import type { WorldJournal } from "@scenurgy/world";
import { reopenCompanionRoot } from "./companion-read";
import {
  selectRegionalSettlement,
  type QualifiedRegionalSettlement,
  type RegionalSelectionServices,
} from "./regional-selection";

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

/** Exact ordinary review shape; only the original object can index private evidence. */
export type QualifiedFlightRegion = Extract<FlightRegionReview, { readonly kind: "Qualified" }>;

interface FlightChoice {
  readonly allowed: GenerationSnapshot;
  readonly selected: QualifiedRegionalSettlement;
  /** Placement chart and cell are captured before the caller regains control. */
  readonly at: (position: Vec3) => boolean;
}
const choices = new WeakMap<
  QualifiedFlightRegion,
  FlightChoice & { readonly journal: WorldJournal; readonly kit: SiteInstallation }
>();

/** @param journal - Original live root. @param kit - Exact installed edition.
 * @param reviewed - The original blinded result; copying it cannot produce authority.
 * @returns A measured choice only for a retaining-enabled, unmodified live root. */
export function readFlightRegionalChoice(
  journal: WorldJournal,
  kit: SiteInstallation,
  reviewed: QualifiedFlightRegion,
): FlightChoice | undefined {
  const choice = choices.get(reviewed);
  return choice?.journal === journal &&
    choice.kit === kit &&
    journal.head() === choice.allowed.head &&
    journal.read() === choice.allowed.view
    ? choice
    : undefined;
}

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
  const allowed = journal.snapshot();
  const { head, view } = allowed;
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
  if (!chart || !address || !includesDiscoveryCell(continuation.regions, address))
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
  const reviewed: QualifiedFlightRegion = freezeData({
    kind: "Qualified",
    region: address,
    type: demand.type,
    provider: pending.venue.provider,
    planned: pending.plannedPlots,
    measured: pending.measuredVenues,
  });
  // A historical fork can get the same public evidence, but its temporary
  // reconstructed parent reader is never kept by a writer-side receipt.
  if (reader === journal && !head.parent && pending.retaining)
    choices.set(reviewed, {
      journal,
      kit,
      allowed,
      selected: pending,
      at(position) {
        const here = regionAtSiteCamera(chart, position);
        return here?.[0] === address[0] && here[1] === address[1];
      },
    });
  return reviewed;
}
