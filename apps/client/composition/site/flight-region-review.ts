import { freezeData, parseDurableId, type Vec3 } from "@scenurgy/contracts";
import type { Cell } from "@scenurgy/settlement-pack";
import { centeredSiteClaimChart } from "@scenurgy/settlement-pack/frontier";
import {
  includesDiscoveryCell,
  regionalSettlementCapability,
  siteDiscoveryPartition,
  type DiscoveryEdgeInput,
} from "@scenurgy/settlement-pack/regional-discovery";
import {
  regionAtSiteCamera,
  restoreSite,
  selectSiteRegionalContinuation,
  siteFrame,
  supportsRegionalContinuation,
  type SiteInstallation,
} from "@scenurgy/settlement-pack/specialists";
import type { GenerationSnapshot } from "@scenurgy/generation";
import type { WorldJournal } from "@scenurgy/world";
import { reopenCompanionRoot } from "./companion-read";
import { routeConnect } from "../transport/native-connect-contract";
import type { SettlementHoldReview } from "../settlement-hold";
import { hasRegionalSequence } from "./regional-sequence-contract";
import {
  pairedRegionalScope,
  selectRegionalSettlement,
  type QualifiedRegionalSettlement,
  type RegionalSelectionServices,
} from "./regional-selection";

/** Identity of the original charter and canonical pair, never a grant. */
interface FlightReviewedScope {
  readonly clause: string;
  readonly edge: DiscoveryEdgeInput;
}

/** Nothing in the flight result carries a reservation or writer receipt. */
export type FlightRegionReview =
  | { readonly kind: "NeedsInput" }
  | {
      readonly kind: "Refused";
      readonly reason: string;
      readonly region?: Cell;
      readonly scope?: FlightReviewedScope;
    }
  | {
      readonly kind: "Qualified";
      readonly region: Cell;
      /** Original authored type, not the selected provider or a guessed dwelling. */
      readonly type: string;
      readonly provider: string;
      readonly planned: number;
      readonly measured: number;
      /** Scoped editions can name the exact charter and adjacent read; neither is a grant. */
      readonly scope?: FlightReviewedScope;
      /** Exact native offer shown by the one-shot author, never a write receipt. */
      readonly window?: {
        readonly edge: string;
        readonly station: number;
        readonly crossingMm: Vec3;
      };
    };

/** Exact ordinary review shape; only the original object can index private evidence. */
export type QualifiedFlightRegion = Extract<FlightRegionReview, { readonly kind: "Qualified" }>;

const sameCell = (a: Cell, b: Cell) => a[0] === b[0] && a[1] === b[1];

type FlightChoice = {
  readonly allowed: GenerationSnapshot;
  /** Placement chart and cell are captured before the caller regains control. */
  readonly at: (position: Vec3) => boolean;
} & (
  | { readonly kind: "Initial"; readonly selected: QualifiedRegionalSettlement }
  | {
      readonly kind: "Subsequent";
      readonly reserve: SettlementHoldReview;
      readonly qualification: string;
      readonly focus: Cell;
    }
);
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

/** @param kit - Exact installed edition. @returns Whether this recipient has
 * both retained Director policies and the existing native preview reader. */
export function supportsSavedFlightRegionReview(kit: SiteInstallation) {
  return (
    supportsRegionalContinuation(kit.metadata) && !!kit.metadata.packPin(routeConnect.namespace)
  );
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
  const { continuation, continuationPolicies } = source;
  if (!continuation && !continuationPolicies) return { kind: "NeedsInput" };
  const chart = centeredSiteClaimChart(source.plan);
  const address = chart && regionAtSiteCamera(chart, frozenEye);
  if (!chart || !address) return { kind: "Refused", reason: "Scope" };
  const anchor = { world: head.world, frame: siteFrame, catalog: head.catalog, seed: head.seed };
  const discovery = {
    ...anchor,
    partition: siteDiscoveryPartition,
    capability: regionalSettlementCapability,
    mode: "discover",
    // Original closed fields and reservations come from the retained source.
    blocked: [],
    maxSamples: 1024,
    maxPages: 4,
    maxBytes: 3 * 1024 * 1024,
  } as const;

  let policy = continuation;
  let inspected: QualifiedFlightRegion["scope"];
  if (continuationPolicies) {
    if (continuation) return { kind: "Refused", reason: "InvalidSource", region: address };
    const { origin } = continuationPolicies;
    if (
      origin.world !== anchor.world ||
      origin.frame !== anchor.frame ||
      origin.catalog !== anchor.catalog ||
      origin.seed !== anchor.seed
    )
      return { kind: "Refused", reason: "InvalidSource", region: address };
    // Pair by the original seed before specializing the scope. If a neighbor
    // lies under a different clause there is no authorized alternate mate.
    const pair = await pairedRegionalScope(
      { ...discovery, regions: continuationPolicies.base.policy.regions },
      anchor,
      address,
      signal,
    );
    if (!current()) return { kind: "Refused", reason: "Stale" };
    if (pair.kind !== "Scoped") return { ...pair, region: address };
    const selected = selectSiteRegionalContinuation(continuationPolicies, [
      pair.edge.lower,
      pair.edge.upper,
    ]);
    if (selected.kind !== "Selected") return { ...selected, region: address };
    policy = selected.policy;
    inspected = { clause: selected.id, edge: selected.edge };
  }
  if (!policy || !includesDiscoveryCell(policy.regions, address))
    return { kind: "Refused", reason: "Scope", region: address };
  if (!supportsSavedFlightRegionReview(kit))
    return { kind: "Refused", reason: "Unsupported", region: address };
  const { demand, retaining, pavementWidthMm } = policy;
  const at = (position: Vec3) => {
    const here = regionAtSiteCamera(chart, position);
    return here !== undefined && sameCell(here, address);
  };
  if (hasRegionalSequence(kit.metadata)) {
    // The immutable saved prior is verified by the native second reviewer.
    // Even a complete cold fork never receives a live approval.
    if (head.parent) return { kind: "Refused", reason: "ReadOnlySequence", region: address };
    if (head.revision === 5)
      return { kind: "Refused", reason: "SequenceComplete", region: address };
    if (head.revision === 2 || head.revision === 4)
      return { kind: "Refused", reason: "SequenceAlreadyHeld", region: address };
    if (head.revision === 3 && continuation && retaining) {
      const { reviewSequentialSettlementHold } = await import("../settlement-hold");
      if (!current()) return { kind: "Refused", reason: "Stale" };
      const prepared = await reviewSequentialSettlementHold(
        journal,
        kit,
        address,
        parseDurableId("player:region-hold-" + crypto.randomUUID(), ""),
        services(),
        signal,
      );
      signal.throwIfAborted();
      if (!current()) return { kind: "Refused", reason: "Stale" };
      if (prepared.kind !== "SequentialReview")
        return { kind: "Refused", reason: prepared.reason, region: address };
      const { placement } = prepared;
      const reviewed: QualifiedFlightRegion = freezeData({
        kind: "Qualified",
        region: address,
        type: demand.type,
        provider: placement.provider,
        planned: placement.planned,
        measured: placement.measured,
      });
      choices.set(reviewed, {
        kind: "Subsequent",
        journal,
        kit,
        allowed,
        at,
        reserve: prepared.reserve,
        qualification: prepared.qualification,
        focus: placement.focus,
      });
      return reviewed;
    }
    if (head.revision !== 1)
      return { kind: "Refused", reason: "IncompleteContext", region: address };
  }
  const pending = await selectRegionalSettlement(
    reader,
    kit,
    {
      demand: { ...demand, style: source.request.style },
      pavementWidthMm,
      ...(retaining && { retaining }),
      discovery: { ...discovery, regions: policy.regions },
    },
    address,
    services(),
    signal,
  );
  signal.throwIfAborted();
  if (!current()) return { kind: "Refused", reason: "Stale" };
  if (pending.kind !== "Qualified")
    return {
      kind: "Refused",
      reason: pending.reason,
      region: address,
      ...(inspected && { scope: inspected }),
    };
  // The native qualifier must return the exact edge checked by the policy
  // resolver. Never relabel a proof obtained from another neighboring pair.
  if (
    inspected &&
    (!sameCell(pending.edge.lower, inspected.edge[0]) ||
      !sameCell(pending.edge.upper, inspected.edge[1]))
  )
    return { kind: "Refused", reason: "InvalidSource", region: address };
  const reviewed: QualifiedFlightRegion = freezeData({
    kind: "Qualified",
    region: address,
    type: demand.type,
    provider: pending.venue.provider,
    planned: pending.plannedPlots,
    measured: pending.measuredVenues,
    ...(inspected && { scope: inspected }),
  });
  // Only the legacy singleton can enter the original live author flow.
  // Neither a scoped review nor a recovered fork may acquire a writer receipt.
  if (
    continuation &&
    !continuationPolicies &&
    reader === journal &&
    !head.parent &&
    pending.retaining
  )
    choices.set(reviewed, {
      kind: "Initial",
      journal,
      kit,
      allowed,
      selected: pending,
      at,
    });
  return reviewed;
}
