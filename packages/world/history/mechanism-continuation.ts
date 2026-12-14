import { mechanismAddressKey } from "@scenurgy/asset-sdk/mechanisms";
import type { MechanismManifest } from "@scenurgy/asset-sdk/mechanisms";
import { canonicalHash, canonicalJson } from "@scenurgy/contracts";
import type { AssetBinding } from "./asset-binding";
import type { WorldJournal } from "./journal";
import type { MechanismCommandRequest } from "./mechanism-command";
import type { WorldHead } from "../state/model";

/**
 * Read-only admission for layouts whose verified birth is followed by
 * interaction commands only. Callers still prove the actual construction,
 * retained provider, birth intent and geometry; a journal receipt alone
 * cannot establish that a child exists or can perform a particular motion.
 *
 * @param journal - Owning journal, including recovered parent history.
 * @param head - Exact head captured before any asynchronous provider checks.
 * @param binding - Original retained owner, not rebuilt provider scratch.
 * @param manifest - Independently checked controls for this exact recipe.
 * @param signal - Cold load lifetime; never publish a stale result.
 * @returns Whether every revision after this owner's birth is attributable
 * to the verified occurrence inventory at a non-decreasing simulation tick.
 */
export async function verifyMechanismContinuation(
  journal: Pick<WorldJournal, "read" | "head" | "birthBatch" | "batchAtRevision" | "admittedBatch">,
  head: WorldHead,
  binding: AssetBinding,
  manifest: MechanismManifest | undefined,
  signal: AbortSignal,
): Promise<boolean> {
  signal.throwIfAborted();
  const birth = journal.birthBatch(binding.owner);
  if (
    journal.head() !== head ||
    journal.read().asset(binding.owner) !== binding ||
    journal.read().entity(binding.owner)?.status !== "live" ||
    binding.recipe.catalog !== head.catalog ||
    !birth ||
    !journal.admittedBatch(birth)
  )
    return false;

  // Prepare a small immutable profile comparison once per installed child.
  // The suffix may revisit it many times; neither meshes nor state samples
  // are needed. Exact stops matter, not just endpoints or control names.
  const profiles = new Map<string, string>();
  for (const control of manifest?.controls ?? []) {
    const key = mechanismAddressKey(control);
    if (profiles.has(key)) return false;
    const { initial, durationTicks, stops } = control;
    profiles.set(key, canonicalJson({ initial, durationTicks, ...(stops && { stops }) }));
  }

  let lastTick = 0;
  for (let revision = birth.revision + 1; revision <= head.revision; revision++) {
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
    const { address, recipe, profile, action, acceptedTick } = event.mechanism;
    const key = mechanismAddressKey({ path: address.occurrencePath, id: address.controlId });
    if (
      address.owner !== binding.owner ||
      recipe !== binding.recipe.digest ||
      profiles.get(key) !== canonicalJson(profile) ||
      acceptedTick < lastTick
    )
      return false;
    lastTick = acceptedTick;
    // A fork inherits its parent's commands verbatim. Reconstruct the request
    // with the timeline of that batch, not the child currently reading it.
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
    const hash = await canonicalHash({ operation: "Mechanism.Command", command });
    signal.throwIfAborted();
    if (journal.head() !== head || hash !== batch.outcome.hash) return false;
  }
  return true;
}
