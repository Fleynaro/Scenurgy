import { canonicalJson, GenerationGateway } from "@scenurgy/contracts";
import { verifyMechanismContinuation } from "@scenurgy/world";
import type { WorldJournal } from "@scenurgy/world";
import { levelsScope, levelsWorldForCatalog } from "./catalog";
import { levelProposal, levelsEntity } from "./generation";
import { levelsAuthority, readLevelLayout } from "./input";
import { measureLevels } from "./materialize";
import type { LevelsMaterializer } from "./materialize";

/** @param journal - Verified immutable logical prefix (root or fork).
 * @param signal - Cancellation fence. @param prepare - Optional untrusted rematerialization.
 * @returns Only a rechecked, still-live birth under the exact saved geometry hashes.
 * No existing binding may become a fresh command. Missing evidence never falls
 * through to a visual preset, alternate catalog, recovery write or terrain path. */
export async function restoreLevels(
  journal: WorldJournal,
  signal: AbortSignal,
  prepare?: LevelsMaterializer,
) {
  signal.throwIfAborted();
  const { head, view } = journal.snapshot(),
    owner = levelsEntity.id;
  const entity = view.entity(owner),
    asset = view.asset(owner),
    birth = journal.birthBatch(owner);
  if (
    !entity ||
    !asset ||
    !birth ||
    head.revision < 1 ||
    birth.revision !== 1 ||
    birth.priorRevision !== 0 ||
    birth !== journal.batchAtRevision(1) ||
    birth.firstSequence !== 1 ||
    birth.nextSequence !== 3 ||
    birth.events.length !== 2 ||
    birth.catalog !== head.catalog ||
    birth.world !== head.world ||
    asset.frame !== levelsScope.frame ||
    asset.owner !== owner ||
    canonicalJson(entity) !== canonicalJson({ ...levelsEntity, status: "live" })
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
  const installed = await levelsWorldForCatalog(birth.catalog);
  if (!installed || (installed.kind === "static" && head.revision !== 1)) return;
  const { catalog, metadata, packageDigest, recipeVersion } = installed;
  if (
    catalog !== birth.catalog ||
    asset.recipe.packageDigest !== packageDigest ||
    asset.recipe.recipeVersion !== recipeVersion ||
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
    const checked = await new GenerationGateway(metadata, levelsAuthority(basis)).admit(
      asset.recipe.source,
    );
    if (
      checked.kind !== "Admitted" ||
      checked.hash !== receipt.outcome.hash ||
      checked.ir.commandId !== commandId
    )
      return;
    const layout = readLevelLayout(checked.ir),
      role = checked.ir.entities[0];
    if (!layout || !role) return;
    const verified = await measureLevels(basis, checked.ir, layout, signal, prepare);
    const expected = levelProposal(role.id, verified);
    if (
      canonicalJson(asset) !== canonicalJson(verified.binding) ||
      canonicalJson(birth.events) !== canonicalJson(expected.events) ||
      canonicalJson(birth.outcome.bindings) !== canonicalJson(expected.bindings)
    )
      return;
    if (
      installed.kind === "interactive" &&
      !(await verifyMechanismContinuation(journal, head, asset, verified.model.mechanisms, signal))
    )
      return;
    signal.throwIfAborted();
    // Receipt-only deliveries, tombstones and writer fence changes can occur
    // during any hash. A later prefix needs a fresh historical check.
    if (journal.head() !== head) return;
    return {
      owner,
      frame: levelsScope.frame,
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
      plan: verified.plan,
      model: verified.model,
      construction: verified.binding.recipe.construction,
      staticContacts: verified.staticContacts,
      measurements: verified.measurements,
    };
  } catch {
    signal.throwIfAborted();
    return;
  }
}
