import { canonicalJson } from "@scenurgy/contracts";
import { columnConflict, surveyColumns } from "@scenurgy/world";
import type { PlanarReservation, WorldHead, WorldJournal, WorldView } from "@scenurgy/world";
import { installedTerrainPortals, portalIds, portalScope } from "./catalog";
import { measurePortal } from "./materialization";
import type { PortalEvidenceAddress } from "./materialization";
import { readStoredDemand } from "./request";

/** The sole durable material owner offered by the bounded installation, not a caller role name. */
export const portalEntity = {
  id: portalIds.owner,
  types: [portalIds.type],
  design: portalIds.design,
};
/** The planar writer reserves the entire XYZ substrate column conservatively. */
export const portalFootprint = {
  min: [portalScope.min[0], portalScope.min[2]] as const,
  max: [portalScope.max[0], portalScope.max[2]] as const,
};
/**
 * @param view - Exact granted frame snapshot, independent of the materializer.
 * @param retained - Only the existing section's own construction and its named claim may overlap.
 * @returns A bounded failure or a complete free-column survey. The rock author owns this one
 * substrate column and has no grant to remove or rewrite another owner's construction.
 */
export function sectionAvailability(view: WorldView, retained: boolean) {
  // A fresh section binds a construction and an independent exclusive claim. Leave capacity
  // for both so the committed frame remains completely surveyable on its very first cold read.
  const frameLimit = 100;
  const survey = surveyColumns(view, portalScope.frame, retained ? frameLimit : frameLimit - 2);
  if (survey.kind === "BudgetExceeded") return survey.kind;
  const blocked = survey.columns.some(
    ({ owner, claim, bounds }) =>
      !(
        retained &&
        owner === portalEntity.id &&
        (claim === undefined || claim === portalIds.claim)
      ) && columnConflict(portalFootprint, bounds),
  );
  return blocked ? ("RejectedAssignment" as const) : undefined;
}
/** @param head - The installed catalog and the revision immediately before publication.
 * @param witness - Physical evidence sealed at that address. @returns The complete planar
 * commitment; disjoint walking volumes alone cannot authorize independent stacked owners. */
export function portalClaim(
  head: Pick<PortalEvidenceAddress, "catalog" | "revision">,
  witness: string,
): PlanarReservation {
  return {
    id: portalIds.claim,
    obligation: portalIds.claim,
    owner: portalEntity.id,
    frame: portalScope.frame,
    bounds: portalFootprint,
    catalog: head.catalog,
    verifiedRevision: head.revision + 1,
    witness,
  };
}
/** @param journal - Live or cold writer with its validated immutable event and receipt indexes.
 * @param head - Head captured in the same synchronous turn as the historical reads.
 * @returns Only the committed section origin that actually belongs to this snapshot's
 * prefix. The first event batch need not correspond to receipt cursor one: earlier terminal
 * cancellations or no-op commands can consume cursors without changing revision zero. */
function publicationOrigin(journal: WorldJournal, head: WorldHead, revision: number) {
  const batch = journal.batchAtRevision(revision);
  if (
    !batch ||
    batch.world !== head.world ||
    batch.catalog !== head.catalog ||
    batch.priorRevision + 1 !== revision ||
    batch.nextSequence !== batch.firstSequence + 3 ||
    batch.events.length !== 3
  )
    return;
  const roles = Object.values(batch.outcome.bindings);
  if (roles.length !== 1 || roles[0] !== portalEntity.id) return;
  const command = batch.outcome.commandId;
  // Only WorldJournal's inherited index can establish ancestor ownership. The current child's
  // timeline is not a substitute, nor is the immediate parent's name necessarily the origin
  // when a read-only continuation is forked again. No search over ancestor Worlds is needed.
  const receipt = head.parent
    ? journal.inheritedReceipt(batch.timeline, command)
    : journal.receipt(command);
  if (
    receipt?.kind !== "Committed" ||
    receipt.world !== batch.world ||
    receipt.timeline !== batch.timeline ||
    receipt.catalog !== batch.catalog ||
    receipt.firstSequence !== batch.firstSequence ||
    receipt.writerEpoch !== batch.writerEpoch ||
    canonicalJson(receipt.outcome) !== canonicalJson(batch.outcome)
  )
    return;
  const prefix = head.parent ?? head;
  if (
    prefix.revision < batch.revision ||
    prefix.nextSequence < batch.nextSequence ||
    prefix.commandCursor < receipt.cursor
  )
    return;
  return { batch, receipt };
}

/** @param journal - Independently recovered root or continuation with an inherited commitment.
 * @param signal - Cancellation fence. @returns The measured passage, transient mesh and original
 * authoring coordinates, or nothing if the bounded publication is missing, changed or superseded.
 * Rebuilds immutable historical evidence; it does not run a command or acquire ancestor authority. */
export async function restoreTerrainPortal(journal: WorldJournal, signal: AbortSignal) {
  signal.throwIfAborted();
  const { head, view } = journal.snapshot(),
    binding = view.asset(portalEntity.id),
    saved = view.reservation(portalIds.claim),
    owner = view.entity(portalEntity.id),
    origin = saved && publicationOrigin(journal, head, saved.verifiedRevision);
  if (
    !origin ||
    !binding ||
    !owner ||
    sectionAvailability(view, true) !== undefined ||
    binding.frame !== portalScope.frame ||
    saved.verifiedRevision !== origin.batch.revision ||
    canonicalJson(owner) !== canonicalJson({ ...portalEntity, status: "live" })
  )
    return;
  // Compare the entire original three-event batch to the current projection, not just the
  // owner/claim names. Replay checks World structure; this adapter checks its specific promise.
  const { batch, receipt } = origin;
  if (
    canonicalJson(batch.events) !==
    canonicalJson([
      { kind: "Entity.Genesis", entity: portalEntity },
      { kind: "Reservation.Claim", reservation: saved },
      { kind: "Asset.Bind", binding },
    ])
  )
    return;
  const { catalog } = await installedTerrainPortals();
  if (batch.catalog !== catalog || !("placement" in binding.recipe)) return;
  const placement = readStoredDemand(binding.recipe.placement);
  if (!placement) return;
  const base: PortalEvidenceAddress = {
    world: batch.world,
    timeline: batch.timeline,
    revision: batch.priorRevision,
    catalog: batch.catalog,
    seed: head.seed, // Immutable World seed across every fork; never taken from recipe input.
  };
  const actual = await measurePortal(base, placement, { signal });
  if (
    actual.kind !== "Measured" ||
    canonicalJson(binding) !== canonicalJson(actual.binding) ||
    canonicalJson(saved) !== canonicalJson(portalClaim(base, actual.witness))
  )
    return;
  signal.throwIfAborted();
  // Rebuilding hashes yields. Never release old live-entity evidence after the caller advanced
  // this writer/head (including destruction or a fence change); retry against the new snapshot.
  if (journal.head() !== head) return;
  return {
    revision: saved.verifiedRevision,
    provenance: {
      world: batch.world,
      timeline: batch.timeline,
      revision: batch.revision,
      commandId: batch.outcome.commandId,
      commandCursor: receipt.cursor,
      firstSequence: batch.firstSequence,
    },
    owner: portalEntity.id,
    frame: portalScope.frame,
    witness: actual.witness,
    placement: actual.placement,
    actualPath: actual.actualPath,
    metrics: actual.metrics,
    passage: actual.passage,
    mesh: actual.mesh,
  };
}
