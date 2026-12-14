import { canonicalJson, parseDurableId } from "@scenurgy/contracts";
import { PersistentIndex } from "../access/index-tree";
import { WorldFault } from "../state/model";
import type { CommandReceipt, CommittedReceipt, EventBatch, WorldHead } from "../state/model";
import type { Proposal } from "./journal";
import { decodeProposal, digest, freezeWorldData } from "../state/proposal";
import { WorldView } from "../state/reducer";

/** Immutable history indexes paired with the authoritative event and receipt cursors. */
export interface WorldHistory {
  /** Single head for logical facts, receipts and writer fence. */
  readonly head: WorldHead;
  /** Pure projection of the event prefix only. */
  readonly view: WorldView;
  /** Terminal receipt lookup by command identity. */
  readonly byCommand: PersistentIndex<CommandReceipt>;
  /** Nonempty domain batches by first event sequence. */
  readonly batches: PersistentIndex<EventBatch>;
  /** Original batch containing each durable genesis, including after destruction or a fork. */
  readonly births: PersistentIndex<EventBatch>;
  /** One nonempty domain batch per resulting revision, including inherited verified history. */
  readonly revisions: PersistentIndex<EventBatch>;
  /** All versioned terminal records by command cursor. */
  readonly receipts: PersistentIndex<CommandReceipt>;
  /** Locks that were active in this prefix and may appear on late cancellations. */
  readonly catalogHistory: PersistentIndex<true>;
}

/** @param value - Nonnegative safe cursor. @returns Lexically sortable index key. */
export function sequenceKey(value: number): string {
  return String(value).padStart(16, "0");
}

/**
 * Advance receipt order once per finalization. Only a nonempty event delta
 * changes the logical World revision and event sequence.
 *
 * @param head - Current writer head.
 * @param eventCount - Number of domain events in this atomic publication.
 * @param catalog - Verified post-publication lock, defaulting to the current lock.
 * @returns Safe, immutable head after finalization.
 */
export function nextHead(head: WorldHead, eventCount: number, catalog = head.catalog): WorldHead {
  const revision = head.revision + Number(eventCount > 0);
  const nextSequence = head.nextSequence + eventCount;
  const commandCursor = head.commandCursor + 1;
  if (![revision, nextSequence, commandCursor].every(Number.isSafeInteger))
    throw new WorldFault("BudgetExceeded", "World counter exhausted");
  return Object.freeze({ ...head, catalog, revision, nextSequence, commandCursor });
}

/**
 * Interpret pin changes through the same pure rule for preparation and recovery.
 * An isolated maintenance event cannot implicitly reinterpret entity writes or
 * testify to new bindings under a different catalog than the command used.
 * @param head - Exact input head used to check proposal pins and historical stamps.
 * @param proposal - Strictly decoded candidate events and role bindings.
 * @param intent - Original normalized command hash, including during recovery.
 * @returns The previous lock or a validated successor lock.
 */
export function catalogAfter(head: WorldHead, proposal: Proposal, intent: string): string {
  // Replay validates historical witness stamps against the same heads that
  // preparation used. The saved witness retains that stamp after later writes.
  for (const event of proposal.events) {
    if (event.kind === "Constraint.Append" &&
      (event.constraint.catalog !== head.catalog || event.constraint.revision !== head.revision + 1 ||
       event.constraint.intent !== intent))
      throw new WorldFault("InvalidProposal", "Constraint evidence does not match the command head");
    if (event.kind === "Reservation.Claim" &&
      (event.reservation.catalog !== head.catalog || event.reservation.verifiedRevision !== head.revision + 1))
      throw new WorldFault("InvalidProposal", "Reservation evidence does not match the accepted head");
    if (event.kind === "Reservation.Use" &&
      (event.use.catalog !== head.catalog || event.use.verifiedRevision !== head.revision + 1))
      throw new WorldFault("InvalidProposal", "Reservation use does not match the accepted head");
    if (event.kind === "Asset.Bind" && event.binding.recipe.catalog !== head.catalog)
      throw new WorldFault("InvalidProposal", "Asset recipe does not match the accepted catalog");
  }
  if (proposal.events.some(event => event.kind === "Mechanism.Command") &&
      (proposal.events.length !== 1 || Object.keys(proposal.bindings).length !== 0))
    throw new WorldFault("InvalidProposal", "Mechanism command requires one isolated event and no role bindings");
  const update = proposal.events.find(event => event.kind === "Catalog.Update");
  if (update === undefined) return head.catalog;
  if (proposal.events.length !== 1 || Object.keys(proposal.bindings).length !== 0 || update.transition.previous !== head.catalog)
    throw new WorldFault("InvalidProposal", "Catalog transition requires the exact current lock and an isolated maintenance batch");
  return update.transition.next;
}

/** @param head - Validated revision-zero head. @returns Empty compatible indexes. */
export function emptyHistory(head: WorldHead): WorldHistory {
  return {
    head,
    view: WorldView.empty(),
    byCommand: PersistentIndex.empty(),
    batches: PersistentIndex.empty(),
    revisions: PersistentIndex.empty(),
    births: PersistentIndex.empty(),
    receipts: PersistentIndex.empty(),
    catalogHistory: PersistentIndex.empty<true>().set(head.catalog, true),
  };
}

/**
 * @param current - Previously visible history.
 * @param head - Validated post-publication counters.
 * @param view - Accepted projection, identical to the old view when the command wrote only a receipt.
 * @param receipt - Terminal receipt for the command.
 * @param batch - Optional nonempty event batch referenced by the receipt.
 * @returns Atomic logical history state.
 */
export function appendHistory(
  current: WorldHistory,
  head: WorldHead,
  view: WorldView,
  receipt: CommandReceipt,
  batch?: EventBatch,
): WorldHistory {
  let births = current.births;
  if (batch) for (const event of batch.events)
    if (event.kind === "Entity.Genesis") births = births.set(event.entity.id, batch);
  return {
    head,
    view,
    births,
    byCommand: current.byCommand.set(receipt.outcome.commandId, receipt),
    batches:
      batch === undefined
        ? current.batches
        : current.batches.set(sequenceKey(batch.firstSequence), batch),
    revisions: batch === undefined ? current.revisions : current.revisions.set(sequenceKey(batch.revision), batch),
    receipts: current.receipts.set(sequenceKey(receipt.cursor), receipt),
    catalogHistory: current.head.catalog === head.catalog
      ? current.catalogHistory
      : current.catalogHistory.set(head.catalog, true),
  };
}

/**
 * Import the earlier explicit event-only format without rehashing its commands.
 * That format had one outcome per event batch and carried no normalizer pin.
 *
 * @param batches - Ordered legacy event-only journal.
 * @yields Terminal records with the provable event cursor mapping.
 */
function* eventOnlyReceipts(batches: readonly EventBatch[]): Iterable<CommandReceipt> {
  for (const [index, batch] of batches.entries()) {
    yield {
      schemaVersion: 1,
      kind: "Committed",
      cursor: index + 1,
      world: batch.world,
      timeline: batch.timeline,
      writerEpoch: batch.writerEpoch,
      catalog: batch.catalog,
      firstSequence: batch.firstSequence,
      outcome: batch.outcome,
    };
  }
}

/**
 * @param batch - Storage-verified batch linked by the receipt.
 * @param receipt - Expected terminal record at this command cursor.
 * @param head - Current event head before replay.
 */
function validateBatch(batch: EventBatch, receipt: CommittedReceipt, head: WorldHead): void {
  if (
    ![1].includes(batch.schemaVersion) ||
    batch.world !== head.world ||
    batch.timeline !== head.timeline ||
    batch.catalog !== receipt.catalog ||
    batch.writerEpoch !== receipt.writerEpoch ||
    batch.firstSequence !== receipt.firstSequence ||
    batch.firstSequence !== head.nextSequence ||
    batch.priorRevision !== head.revision ||
    batch.revision !== head.revision + 1 ||
    batch.events.length === 0 ||
    batch.nextSequence !== head.nextSequence + batch.events.length ||
    canonicalJson(batch.outcome) !== canonicalJson(receipt.outcome)
  ) {
    throw new WorldFault("InvalidProposal", "Invalid replay batch chain");
  }
}

/**
 * Replay command and event order together. A receipt-only binding is checked
 * at its original cursor, so a later tombstone never invalidates the older
 * receipt or revives its entity on redelivery.
 *
 * @param initial - Empty timeline history.
 * @param batches - Ordered, integrity-verified event prefix.
 * @param writerEpoch - Last persisted epoch, including acquisitions without writes.
 * @param receipts - Explicit terminal prefix. Omit only to read the earlier event-only format.
 * @returns Rebuilt immutable history without invoking effects or live verifiers.
 */
export function replayHistory(
  initial: WorldHistory,
  batches: readonly EventBatch[],
  writerEpoch: number,
  receipts?: readonly CommandReceipt[],
): WorldHistory {
  let current = initial;
  let batchIndex = 0;
  for (const receipt of receipts ?? eventOnlyReceipts(batches)) {
    const head = current.head;
    const outcome = receipt.outcome;
    if (
      ![1].includes(receipt.schemaVersion) ||
      !["Committed", "Cancelled"].includes(receipt.kind) ||
      receipt.world !== head.world ||
      receipt.timeline !== head.timeline ||
      (receipt.catalog !== head.catalog &&
        (receipt.kind !== "Cancelled" || current.catalogHistory.get(receipt.catalog) !== true)) ||
      receipt.cursor !== head.commandCursor + 1 ||
      !Number.isSafeInteger(receipt.writerEpoch) ||
      receipt.writerEpoch < head.writerEpoch ||
      !digest(outcome.hash) ||
      current.byCommand.get(outcome.commandId) !== undefined ||
      (receipt.admission !== undefined &&
        (![1].includes(receipt.admission.schemaVersion) ||
          ![1].includes(receipt.admission.normalizerVersion)))
    ) {
      throw new WorldFault("InvalidProposal", "Invalid replay command chain");
    }
    parseDurableId(outcome.commandId, "/outcome/commandId");
    if (receipt.kind === "Cancelled") {
      // Cancellation can consume a command cursor but never an event slot,
      // and it cannot claim bindings or a different World revision.
      if ("firstSequence" in receipt || "bindings" in outcome || outcome.revision !== head.revision)
        throw new WorldFault("InvalidProposal", "Invalid cancelled receipt");
      const next = nextHead({ ...head, writerEpoch: receipt.writerEpoch }, 0);
      current = appendHistory(current, next, current.view, freezeWorldData(structuredClone(receipt)));
      continue;
    }
    const batch = receipt.firstSequence === undefined ? undefined : batches[batchIndex++];
    if (receipt.firstSequence !== undefined && batch === undefined)
      throw new WorldFault("InvalidProposal", "Missing replay event batch");
    if (batch !== undefined) validateBatch(batch, receipt, head);
    const proposal = decodeProposal({ events: batch?.events ?? [], bindings: receipt.outcome.bindings });
    if (batch !== undefined && canonicalJson(proposal.events) !== canonicalJson(batch.events))
      throw new WorldFault("InvalidProposal", "Noncanonical event batch");
    const catalog = catalogAfter(head, proposal, outcome.hash);
    // A verified lock update changes head authority and invalidates attempts
    // without changing any already committed projection or logical identity.
    const view = batch === undefined || catalog !== head.catalog ? current.view : current.view.reduce(proposal.events);
    const next = nextHead({ ...head, writerEpoch: receipt.writerEpoch }, proposal.events.length, catalog);
    if (
      outcome.revision !== next.revision ||
      Object.values(proposal.bindings).some((id) => view.entity(id)?.status !== "live")
    )
      throw new WorldFault("InvalidProposal", "Invalid replay binding or outcome revision");
    const result = Object.freeze({ ...outcome, bindings: proposal.bindings });
    const restored = freezeWorldData({
      ...receipt,
      outcome: result,
      ...(receipt.admission === undefined ? {} : { admission: { ...receipt.admission } }),
    });
    const storedBatch =
      batch === undefined
        ? undefined
        : Object.freeze({ ...batch, events: proposal.events, outcome: result });
    current = appendHistory(current, next, view, restored, storedBatch);
  }
  if (batchIndex !== batches.length)
    throw new WorldFault("InvalidProposal", "Unmatched replay event batch");
  if (!Number.isSafeInteger(writerEpoch) || writerEpoch < current.head.writerEpoch)
    throw new WorldFault("InvalidProposal", "Invalid restored writer fence");
  return { ...current, head: Object.freeze({ ...current.head, writerEpoch }) };
}
