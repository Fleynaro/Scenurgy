import { ContractFault, freezeData, parseDurableId, type DurableId } from "@scenurgy/contracts";
import {
  canonicalDiscoveryEdge,
  regionalSettlementCapability,
  siteDiscoveryPartition,
  type DiscoveryEdgeInput,
} from "@scenurgy/settlement-pack/regional-discovery";
import {
  restoreSite,
  siteFrame,
  type SiteInstallation,
} from "@scenurgy/settlement-pack/specialists";
import type { WorldHead, WorldJournal } from "@scenurgy/world";
import { reserveReviewedSettlement, reviewSequentialSettlementHold } from "../settlement-hold";
import { reviewRegionalRaisedPair, submitRegionalRaisedPair } from "./regional-pair";
import { hasRegionalSequence } from "./regional-sequence-contract";
import { pairedRegionalScope, type RegionalSelectionServices } from "./regional-selection";

export const regionalPublicationEdition = "site:regional-publication/v1";
type RootFence = Pick<
  WorldHead,
  | "world"
  | "timeline"
  | "seed"
  | "catalog"
  | "revision"
  | "writerEpoch"
  | "commandCursor"
  | "nextSequence"
>;

/** Separate typed Director release request for exactly one native road and dwelling.
 * These are coarse scope addresses, not building positions, an edge port, or camera state.
 * This live request does not extend the immutable survey, stand in for a hold,
 * or enable this operation on a default, archived or new installation. */
export interface RegionalPublicationIntent {
  readonly edition: typeof regionalPublicationEdition;
  readonly source: RootFence;
  readonly edge: DiscoveryEdgeInput;
  readonly command: DurableId;
  readonly type: string;
  readonly pavementWidthMm: number;
  /** Optional exact stock requirement; another solid candidate is not a substitute. */
  readonly provider?: string;
}

const stale = { kind: "Unresolved", reason: "Stale" } as const;
const unsupported = { kind: "Unresolved", reason: "Unsupported" } as const;
const scopeDenied = { kind: "Refused", reason: "Scope" } as const;
const pinDenied = { kind: "Refused", reason: "HardPin" } as const;
const incomplete = { kind: "Unresolved", reason: "IncompleteContext" } as const;

const sameEdge = (
  a: NonNullable<ReturnType<typeof canonicalDiscoveryEdge>>,
  b: NonNullable<ReturnType<typeof canonicalDiscoveryEdge>>,
) =>
  a.axis === b.axis &&
  a.cut === b.cut &&
  a.lower[0] === b.lower[0] &&
  a.lower[1] === b.lower[1] &&
  a.upper[0] === b.upper[0] &&
  a.upper[1] === b.upper[1];

/** Independently prepare this request from authenticated original Director and
 * native geometry. Does not append even a command receipt. */
async function prepare(
  world: WorldJournal,
  kit: SiteInstallation,
  intent: RegionalPublicationIntent,
  services: RegionalSelectionServices,
  signal: AbortSignal,
  ownsWriter: () => boolean,
) {
  signal.throwIfAborted();
  const before = world.snapshot(),
    { head, view } = before;
  let live = true;
  const active = () => (live &&= !signal.aborted && ownsWriter());
  const current = () => active() && world.head() === head && world.read() === view;
  if (!current()) return stale;
  if (
    !hasRegionalSequence(kit.metadata) ||
    head.catalog !== kit.metadata.lock ||
    head.revision !== 3 ||
    head.parent
  )
    return unsupported;
  // A JS host must also pass the version and root fence at runtime, even
  // though the call signature exposes the exact typed Director envelope.
  const wire: { readonly edition: unknown; readonly source?: RootFence } = intent;
  const { source, edition } = wire;
  const { edge: requested, command, type, pavementWidthMm, provider } = intent;
  if (
    edition !== regionalPublicationEdition ||
    !source ||
    source.world !== head.world ||
    source.timeline !== head.timeline ||
    source.seed !== head.seed ||
    source.catalog !== head.catalog ||
    source.revision !== head.revision ||
    source.writerEpoch !== head.writerEpoch ||
    source.commandCursor !== head.commandCursor ||
    source.nextSequence !== head.nextSequence
  )
    return stale;
  const edge = canonicalDiscoveryEdge(requested);
  if (
    !edge ||
    (provider !== undefined &&
      (typeof provider !== "string" || !provider.length || provider.length > 192))
  )
    return scopeDenied;
  // Keep either inspection order for the actual native observer, while the
  // scope and publication command identity always describe the same shared edge.
  const first = [...requested[0]] as const;
  let reserveId: DurableId, pairId: DurableId;
  try {
    const id = parseDurableId(command, "/regional-publication/command");
    reserveId = parseDurableId(id + ":reserve", "/regional-publication/reserve");
    pairId = parseDurableId(id + ":pair", "/regional-publication/pair");
  } catch (error) {
    if (!(error instanceof ContractFault)) throw error;
    return scopeDenied;
  }
  if (world.receipt(reserveId) || world.receipt(pairId)) return stale;
  const saved = await restoreSite(world, undefined, kit).catch(() => undefined);
  signal.throwIfAborted();
  if (!current()) return stale;
  const policy = saved?.continuation;
  if (!policy?.retaining || saved?.continuationPolicies) return incomplete;
  if (type !== policy.demand.type || pavementWidthMm !== policy.pavementWidthMm) return pinDenied;
  const anchor = { world: head.world, frame: siteFrame, catalog: head.catalog, seed: head.seed };
  const scoped = await pairedRegionalScope(
    {
      ...anchor,
      partition: siteDiscoveryPartition,
      capability: regionalSettlementCapability,
      mode: "discover",
      regions: policy.regions,
      blocked: [],
      maxSamples: 1024,
      maxPages: 4,
      maxBytes: 3 * 1024 * 1024,
    },
    anchor,
    first,
    signal,
  );
  if (!current()) return stale;
  if (scoped.kind !== "Scoped" || !sameEdge(edge, scoped.edge)) return scopeDenied;
  const prepared = await reviewSequentialSettlementHold(
    world,
    kit,
    first,
    reserveId,
    services,
    signal,
  );
  if (!current()) return stale;
  if (prepared.kind !== "SequentialReview") return prepared;
  if (!sameEdge(edge, prepared.edge)) return scopeDenied;
  if (provider !== undefined && prepared.placement.provider !== provider) return pinDenied;
  const summary = freezeData({
    kind: "ReviewedRegionalRelease" as const,
    edge,
    qualification: prepared.qualification,
    reservationIntent: prepared.reserve.hash,
    provider: prepared.placement.provider,
    page: prepared.placement.focus,
  });
  return { kind: "Prepared" as const, active, current, prepared, summary, pairId };
}

type Prepared = Extract<Awaited<ReturnType<typeof prepare>>, { kind: "Prepared" }>;

/** Bind only inside a host that already owns this live journal. The writer
 * lease (including epoch and cancellation) is external to the draft, never
 * computed from JSON, camera movement, a saved preview or geological evidence.
 * This prototype does not register a tool, tick or standing permission. */
export function createRegionalPublicationHost(
  world: WorldJournal,
  kit: SiteInstallation,
  services: RegionalSelectionServices,
  ownsWriter: () => boolean,
) {
  const scoped = new WeakMap<Prepared["summary"], Prepared>();
  return {
    /** Read-only intent check; callers may present the verified result for a separate approval. */
    async review(intent: RegionalPublicationIntent, signal: AbortSignal) {
      const run = await prepare(world, kit, intent, services, signal, ownsWriter);
      if (run.kind !== "Prepared") return run;
      scoped.set(run.summary, run);
      return run.summary;
    },
    /** Explicitly authorized application. Only an original review in this
     * host can be consumed, once, while still current; a Flight preview is
     * intentionally not accepted here. Actual writes use the existing F11. */
    async publish(review: Prepared["summary"], signal: AbortSignal) {
      signal.throwIfAborted();
      const run = scoped.get(review);
      scoped.delete(review);
      if (!run?.current() || !ownsWriter()) return stale;
      const { reserve, qualification } = run.prepared;
      const held = await reserveReviewedSettlement(world, reserve, signal, run.current);
      if (held.kind !== "Committed") return held;
      const revision = held.outcome.revision;
      const { head, view } = world.snapshot();
      // Reserve is already durable, even when Build is cancelled or lost its
      // revision. Advertise it as held; never imply either a rollback or a body.
      const stop = (reason: string) =>
        ({ kind: "Reserved", revision, hold: reserve.edge, reason }) as const;
      const current = () =>
        !signal.aborted && run.active() && world.head() === head && world.read() === view;
      if (
        head.revision !== revision ||
        view.reservation(reserve.edge)?.verifiedRevision !== revision ||
        world.batchAtRevision(revision)?.outcome.hash !== reserve.hash ||
        !current()
      )
        return stop(signal.aborted ? "Cancelled" : "Stale");
      try {
        const approved = await reviewRegionalRaisedPair(
          world,
          kit,
          reserve.edge,
          qualification,
          run.pairId,
          services,
          signal,
          current,
        );
        if (!current()) return stop("Stale");
        if (approved.kind !== "Review") return stop(approved.reason);
        const [house] = approved.companions ?? [];
        if (!house) return stop("IncompleteContext");
        const released = await submitRegionalRaisedPair(world, approved, signal);
        if (released.kind !== "Committed")
          return stop(released.kind === "Unresolved" ? released.reason : released.kind);
        const finalRevision = released.outcome.revision;
        const batch = world.batchAtRevision(finalRevision);
        if (
          !batch ||
          batch.outcome.hash !== approved.hash ||
          batch !== world.birthBatch(approved.owner) ||
          batch !== world.birthBatch(house) ||
          world.read().reservationUse(approved.owner)?.obligation !== reserve.edge ||
          world.read().reservationUse(house)?.obligation !== reserve.edge
        )
          return { kind: "Recorded" as const, revision: finalRevision };
        return {
          kind: "Built" as const,
          revision: finalRevision,
          hold: reserve.edge,
          road: approved.owner,
          dwelling: house,
        };
      } catch (error) {
        if (signal.aborted || !run.active()) return stop("Cancelled");
        throw error;
      }
    },
  };
}
