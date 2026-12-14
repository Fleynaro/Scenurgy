import { canonicalJson, GenerationGateway } from "@scenurgy/contracts";
import type { WorldJournal } from "@scenurgy/world";
import { cosmosScope, cosmosWorld } from "./catalog";
import { cosmicProposal, cosmosEntity } from "./generation";
import { cosmosAuthority, readCosmosLayout } from "./input";
import { measureCosmos } from "./materialize";
import type { CosmosMaterializer } from "./materialize";

/** @param journal - Verified immutable logical prefix (root or fork).
 * @param signal - Cancellation fence. @param prepare - Optional untrusted rematerialization.
 * @returns Only a rechecked, still-live birth under the exact saved geometry hashes.
 * No existing binding may become a fresh command. Missing evidence never falls
 * through to a visual preset, alternate catalog, recovery write or terrain path. */
export async function restoreCosmos(
  journal: WorldJournal,
  signal: AbortSignal,
  prepare?: CosmosMaterializer,
) {
  signal.throwIfAborted();
  const { head, view } = journal.snapshot(),
    owner = cosmosEntity.id;
  const entity = view.entity(owner),
    asset = view.asset(owner),
    birth = journal.birthBatch(owner);
  if (
    !entity ||
    !asset ||
    !birth ||
    head.revision !== 1 ||
    birth.revision !== 1 ||
    birth.priorRevision !== 0 ||
    birth !== journal.batchAtRevision(1) ||
    birth.firstSequence !== 1 ||
    birth.nextSequence !== 3 ||
    birth.events.length !== 2 ||
    birth.catalog !== head.catalog ||
    birth.world !== head.world ||
    asset.frame !== cosmosScope.frame ||
    asset.owner !== owner ||
    canonicalJson(entity) !== canonicalJson({ ...cosmosEntity, status: "live" })
  )
    return;
  const commandId = birth.outcome.commandId;
  const receipt = head.parent
    ? journal.inheritedReceipt(birth.timeline, commandId)
    : journal.receipt(commandId);
  const prefix = head.parent ?? head;
  if (
    receipt?.kind !== "Committed" ||
    !receipt.admission ||
    receipt.world !== birth.world ||
    receipt.timeline !== birth.timeline ||
    receipt.catalog !== birth.catalog ||
    receipt.firstSequence !== birth.firstSequence ||
    receipt.writerEpoch !== birth.writerEpoch ||
    receipt.cursor < 1 ||
    receipt.cursor > prefix.commandCursor ||
    prefix.revision < birth.revision ||
    prefix.nextSequence < birth.nextSequence ||
    canonicalJson(receipt.outcome) !== canonicalJson(birth.outcome)
  )
    return;
  const { catalog, metadata, packageDigest } = await cosmosWorld();
  if (
    catalog !== birth.catalog ||
    asset.recipe.packageDigest !== packageDigest ||
    !("source" in asset.recipe) ||
    typeof asset.recipe.source !== "string"
  )
    return;
  const basis = {
    world: birth.world,
    timeline: birth.timeline,
    revision: birth.priorRevision,
    catalog,
    seed: head.seed,
    writerEpoch: birth.writerEpoch,
    nextSequence: birth.firstSequence,
  };
  try {
    // Read-only validation of retained source under its original address. Never
    // open WorldProtocol or run the author, solver or a generation coordinator.
    const checked = await new GenerationGateway(metadata, cosmosAuthority(basis)).admit(
      asset.recipe.source,
    );
    if (
      checked.kind !== "Admitted" ||
      checked.hash !== receipt.outcome.hash ||
      checked.ir.commandId !== commandId
    )
      return;
    const layout = readCosmosLayout(checked.ir),
      role = checked.ir.entities[0];
    if (!layout || !role) return;
    const verified = await measureCosmos(basis, checked.ir, layout, signal, prepare);
    const expected = cosmicProposal(role.id, verified);
    if (
      canonicalJson(asset) !== canonicalJson(verified.binding) ||
      canonicalJson(birth.events) !== canonicalJson(expected.events) ||
      canonicalJson(birth.outcome.bindings) !== canonicalJson(expected.bindings)
    )
      return;
    signal.throwIfAborted();
    // Receipt-only deliveries, tombstones and writer fence changes can occur
    // during any hash. A later prefix needs a fresh historical check.
    if (journal.head() !== head) return;
    return {
      owner,
      frame: cosmosScope.frame,
      revision: 1 as const,
      provenance: {
        world: birth.world,
        timeline: birth.timeline,
        revision: birth.revision,
        commandId,
        commandCursor: receipt.cursor,
        firstSequence: birth.firstSequence,
      },
      layout: verified.layout,
      witness: verified.witness,
      recipeDigest: asset.recipe.digest,
      placements: verified.placements,
      measurements: verified.measurements,
    };
  } catch {
    signal.throwIfAborted();
    return;
  }
}
