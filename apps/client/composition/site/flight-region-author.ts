import { freezeData, parseDurableId, type DurableId, type Vec3 } from "@scenurgy/contracts";
import type { GenerationSnapshot } from "@scenurgy/generation";
import type { Cell } from "@scenurgy/settlement-pack";
import type { SiteInstallation } from "@scenurgy/settlement-pack/specialists";
import type { WorldJournal } from "@scenurgy/world";
import { reserveReviewedSettlement, reviewSelectedSettlementHold } from "../settlement-hold";
import { readRegionalReservation } from "../regional-reservations";
import { readFlightRegionalChoice, type QualifiedFlightRegion } from "./flight-region-review";
import { reviewRegionalRaisedPair, submitRegionalRaisedPair } from "./regional-pair";
import { hasRegionalSequence } from "./regional-sequence-contract";
import type { RegionalSelectionServices } from "./regional-selection";

/** An explicitly committed hold with no road or dwelling published yet. */
export interface FlightRegionalHold {
  readonly kind: "Held";
  readonly region: QualifiedFlightRegion["region"];
  readonly proposal: QualifiedFlightRegion;
  readonly reservation: DurableId;
  readonly revision: number;
}

/** Pinned existing journal records, not mesh residency or physical player readiness. */
export interface FlightRegionalBuilt {
  readonly kind: "Built";
  readonly road: DurableId;
  readonly dwelling: DurableId;
  readonly revision: number;
  /** Exact native page for an optional camera bookmark; never an owner grant. */
  readonly focus: Cell;
  /** Keeping the live root open never resumes an archived writer. */
  readonly sequence?: "review-another" | "reopen";
  /** Set by the presentation host only after that exact camera stamp passes. */
  readonly bookmarkReady?: true;
}
type Unresolved = { readonly kind: "Unresolved"; readonly reason: string };
/** Publication returned a terminal receipt but the latest UI reader could
 * not retrieve its expected records. It would be false to say nothing changed. */
interface Recorded {
  readonly kind: "Recorded";
  readonly revision: number;
}
export type RegionalHoldResult = FlightRegionalHold | Unresolved | Recorded;
export type RegionalBuildResult = FlightRegionalBuilt | Unresolved | Recorded;
type Camera = () => Vec3;
type FlightReceipt = QualifiedFlightRegion | FlightRegionalHold;
interface HeldEvidence {
  readonly allowed: GenerationSnapshot;
  readonly qualification: string;
  readonly focus: Cell;
  readonly at: (eye: Vec3) => boolean;
}
const stale = { kind: "Unresolved", reason: "Stale" } as const;
const incomplete = { kind: "Unresolved", reason: "IncompleteContext" } as const;

/** Only root-owned flight authoring may call these methods, after independent explicit clicks. */
export interface FlightRegionalAuthor {
  /** @param receipt - Original exact eligible preview or hold.
   * @param point - Current logical eye. @returns Whether the original scope remains current. */
  current(receipt: FlightReceipt, point: Vec3): boolean;
  /** @param receipt - Exact eligible live preview. @param camera - Live scope receiver.
   * @param signal - User/viewport attempt. @returns Verified reservation or refusal; no geometry. */
  reserve(
    receipt: QualifiedFlightRegion,
    camera: Camera,
    signal: AbortSignal,
  ): Promise<RegionalHoldResult>;
  /** @param receipt - This author's original retained hold, even if its old approval was retired.
   * @param camera - Live scope receiver. @param signal - Explicit recovery lifetime.
   * @returns A fresh non-writing review of that exact reserve, never a new claim or build. */
  readonly renew?: (
    receipt: FlightRegionalHold,
    camera: Camera,
    signal: AbortSignal,
  ) => Promise<RegionalHoldResult>;
  /** @param receipt - Separately committed hold. @param camera - Live scope receiver.
   * @param signal - New separately authorized attempt. @returns Both owners or refusal. */
  build(
    receipt: FlightRegionalHold,
    camera: Camera,
    signal: AbortSignal,
  ): Promise<RegionalBuildResult>;
}

/** @param journal - Ordinary active root writer, not the reconstructed preview copy.
 * @param kit - Exact installed scoped edition. @param services - Existing deferred compute loan.
 * @returns Live two-stage UI recipient, or no writer for a read-only Continue fork.
 * No camera change, default registration, restore or automatic callback calls either action. */
export function createFlightRegionalAuthor(
  journal: WorldJournal,
  kit: SiteInstallation,
  services: () => RegionalSelectionServices,
): (FlightRegionalAuthor & Required<Pick<FlightRegionalAuthor, "renew">>) | undefined {
  if (journal.head().parent || journal.head().catalog !== kit.metadata.lock) return;
  const held = new WeakMap<FlightRegionalHold, HeldEvidence>();
  const retired = new WeakSet<FlightReceipt>();
  const same = (source: GenerationSnapshot) =>
    journal.head() === source.head && journal.read() === source.view;
  const recorded = (revision: number, hash: string) => {
    const batch = journal.batchAtRevision(revision);
    return batch?.outcome.hash === hash ? batch : undefined;
  };
  const current = (receipt: FlightReceipt, point: Vec3) => {
    const proof =
      receipt.kind === "Held" ? held.get(receipt) : readFlightRegionalChoice(journal, kit, receipt);
    if (!proof || retired.has(receipt)) return false;
    if (same(proof.allowed) && proof.at(point)) return true;
    retired.add(receipt);
    return false;
  };
  /** @returns An irreversible per-attempt negative fence: re-entering the
   * region cannot reanimate a review invalidated during actual verification.
   * Retreat without generating into the neighboring region. */
  const fence = (receipt: FlightReceipt, camera: Camera, signal: AbortSignal) => {
    let allowed = true;
    return () => (allowed &&= !signal.aborted && current(receipt, camera()));
  };
  /** Keep a cancelled approval retired even if verifier cancellation throws
   * before another scope read. Removing the listener cannot revive it. */
  async function cancellable<T>(
    receipt: FlightReceipt,
    signal: AbortSignal,
    delivery: () => Promise<T>,
  ): Promise<T> {
    const stop = () => {
      retired.add(receipt);
    };
    if (signal.aborted) stop();
    signal.throwIfAborted();
    signal.addEventListener("abort", stop, { once: true });
    try {
      return await delivery();
    } finally {
      signal.removeEventListener("abort", stop);
    }
  }
  const command = (operation: "hold" | "pair") =>
    parseDurableId("player:region-" + operation + "-" + crypto.randomUUID(), "");

  return {
    current,
    reserve: (receipt, camera, signal) =>
      cancellable(receipt, signal, async () => {
        const proof = readFlightRegionalChoice(journal, kit, receipt);
        const permitted = fence(receipt, camera, signal);
        if (!proof || !permitted()) return stale;
        const placement =
          proof.kind === "Initial"
            ? proof.selected.retaining && {
                qualification: proof.selected.digest,
                focus: proof.selected.retaining.lot.sourcePage,
              }
            : { qualification: proof.qualification, focus: proof.focus };
        if (!placement) return stale;
        const approval =
          proof.kind === "Subsequent"
            ? proof.reserve
            : await reviewSelectedSettlementHold(journal, proof.selected, command("hold"), signal);
        signal.throwIfAborted();
        if (!permitted()) return stale;
        if (approval.kind !== "Review") return approval;
        const outcome = await reserveReviewedSettlement(journal, approval, signal, permitted);
        // Do not claim that cancellation rolled back an already committed batch.
        if (outcome.kind !== "Committed")
          return {
            kind: "Unresolved",
            reason: outcome.kind === "Unresolved" ? outcome.reason : outcome.kind,
          };
        const allowed = journal.snapshot();
        const revision = outcome.outcome.revision;
        const claim = allowed.view.reservation(approval.edge);
        const batch = recorded(revision, approval.hash);
        if (!batch || !claim || claim.verifiedRevision !== revision)
          return { kind: "Recorded", revision };
        // The next explicit click may only spend the just-committed exact hold.
        // If another command actually advanced while the promise settled,
        // report the true reservation but issue no usable follow-up approval.
        const receiptForBuild: FlightRegionalHold = freezeData({
          kind: "Held",
          region: receipt.region,
          proposal: receipt,
          reservation: approval.edge,
          revision,
        });
        if (allowed.head.revision === revision && proof.at(camera()) && !signal.aborted)
          held.set(receiptForBuild, {
            allowed,
            ...placement,
            at: proof.at,
          });
        return receiptForBuild;
      }),

    async renew(receipt, camera, signal) {
      signal.throwIfAborted();
      const prior = held.get(receipt);
      const snap = journal.snapshot();
      // An attempted command may append a refusal without a domain change.
      // Only this exact still-held view, original epoch and region can get
      // new permission. A later domain version or Continue is not recoverable.
      if (
        !prior ||
        snap.view !== prior.allowed.view ||
        snap.head.revision !== receipt.revision ||
        snap.head.writerEpoch !== prior.allowed.head.writerEpoch ||
        snap.head.parent ||
        !prior.at(camera())
      )
        return stale;
      const exact = await readRegionalReservation(journal, receipt.reservation, kit.metadata);
      signal.throwIfAborted();
      if (!exact || !same(snap) || !prior.at(camera()) || held.get(receipt) !== prior) return stale;
      const next = Object.freeze({ ...receipt });
      retired.add(receipt);
      held.delete(receipt);
      held.set(next, { ...prior, allowed: snap });
      return next;
    },

    build: (receipt, camera, signal) =>
      cancellable(receipt, signal, async () => {
        const proof = held.get(receipt);
        const permitted = fence(receipt, camera, signal);
        if (!proof || !permitted()) return stale;
        const approved = await reviewRegionalRaisedPair(
          journal,
          kit,
          receipt.reservation,
          proof.qualification,
          command("pair"),
          services(),
          signal,
          permitted,
        );
        signal.throwIfAborted();
        if (!permitted()) return stale;
        if (approved.kind !== "Review") return approved;
        const [dwelling] = approved.companions ?? [];
        if (!dwelling) return incomplete;
        const outcome = await submitRegionalRaisedPair(journal, approved, signal).catch(
          (error: unknown) => {
            signal.throwIfAborted();
            throw error;
          },
        );
        if (outcome.kind !== "Committed") {
          signal.throwIfAborted();
          if (retired.has(receipt)) return stale;
          return {
            kind: "Unresolved",
            reason: outcome.kind === "Unresolved" ? outcome.reason : outcome.kind,
          };
        }
        const revision = outcome.outcome.revision;
        const batch = recorded(revision, approved.hash);
        if (
          !batch ||
          journal.birthBatch(approved.owner) !== batch ||
          journal.birthBatch(dwelling) !== batch ||
          journal.read().reservationUse(approved.owner)?.obligation !== receipt.reservation ||
          journal.read().reservationUse(dwelling)?.obligation !== receipt.reservation
        )
          return { kind: "Recorded", revision };
        held.delete(receipt);
        return freezeData({
          kind: "Built",
          road: approved.owner,
          dwelling,
          revision,
          focus: proof.focus,
          ...(hasRegionalSequence(kit.metadata) && {
            sequence: revision === 3 ? ("review-another" as const) : ("reopen" as const),
          }),
        });
      }),
  };
}
