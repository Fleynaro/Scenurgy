import { canonicalHash, canonicalJson, GenerationGateway } from "@scenurgy/contracts";
import type {
  AssetBinding,
  MechanismCommandRequest,
  WorldHead,
  WorldJournal,
} from "@scenurgy/world";
import { mechanismAddressKey } from "@scenurgy/asset-sdk/mechanisms";
import type { MechanismManifest } from "@scenurgy/asset-sdk/mechanisms";
import { levelsScope, levelsWorldForCatalog } from "./catalog";
import { levelProposal, levelsEntity } from "./generation";
import { levelsAuthority, readLevelLayout } from "./input";
import { measureLevels } from "./materialize";
import type { LevelsMaterializer } from "./materialize";

/** The installed level accepts only one assembly birth and ordinary
 * World.Interact thereafter. The generic reducer knows track arithmetic,
 * but not the installed provider's child addresses or command semantics.
 * Check both against the immutable recipe before any interactive view opens. */
async function verifyMechanismSuffix(
  journal: WorldJournal,
  head: WorldHead,
  binding: AssetBinding,
  manifest: MechanismManifest | undefined,
  signal: AbortSignal,
): Promise<boolean> {
  const profiles = new Map(
    manifest?.controls.map(({ path, id, initial, durationTicks, stops }) => [
      mechanismAddressKey({ ...(path === undefined ? {} : { path }), id }),
      canonicalJson({ initial, durationTicks, ...(stops === undefined ? {} : { stops }) }),
    ]),
  );
  let latestTick = 0;
  for (let revision = 2; revision <= head.revision; revision++) {
    signal.throwIfAborted();
    const batch = journal.batchAtRevision(revision);
    const event = batch?.events[0];
    if (
      !batch ||
      batch.world !== head.world ||
      batch.catalog !== head.catalog ||
      batch.priorRevision !== revision - 1 ||
      batch.events.length !== 1 ||
      event?.kind !== "Mechanism.Command" ||
      !journal.admittedBatch(batch)
    )
      return false;

    const { address, acceptedTick, recipe, profile, action } = event.mechanism;
    const key = mechanismAddressKey({ path: address.occurrencePath, id: address.controlId });
    if (
      address.owner !== binding.owner ||
      recipe !== binding.recipe.digest ||
      profiles.get(key) !== canonicalJson(profile) ||
      acceptedTick < latestTick
    )
      return false;
    latestTick = acceptedTick;
    const command: MechanismCommandRequest = {
      schemaVersion: 1,
      world: batch.world,
      timeline: batch.timeline,
      catalog: batch.catalog,
      commandId: batch.outcome.commandId,
      expectedRevision: batch.priorRevision,
      address,
      action,
    };
    if ((await canonicalHash({ operation: "Mechanism.Command", command })) !== batch.outcome.hash)
      return false;
  }
  return true;
}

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
      !(await verifyMechanismSuffix(journal, head, asset, verified.model.mechanisms, signal))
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
