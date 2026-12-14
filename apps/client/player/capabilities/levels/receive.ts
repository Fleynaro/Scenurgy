import type { LevelsMaterializer } from "@scenurgy/levels-pack/world";
import { levelsCapability, levelsWorld, restoreLevels } from "@scenurgy/levels-pack/world";
import { InstalledLayoutRegistry } from "@scenurgy/generation";
import { playerGenesis, PlayerRefusal } from "@scenurgy/player-sdk";
import type { PlayerControls, PlayerSource } from "@scenurgy/player-sdk";
import type { OperationObservation } from "@scenurgy/telemetry";
import { WorldJournal } from "@scenurgy/world";

type Observation = (phase: string) => OperationObservation;

/** @param source - Request or historical journal, never a command from the archive.
 * @param signal - Current player launch.
 * @param observe - Nested generation and World observations.
 * @param trace - Host decision sink, if present.
 * @param prepare - Detached candidate materialization only.
 * @returns The unique writer for a fresh request, or the existing fork unchanged. */
async function execute(
  source: PlayerSource,
  signal: AbortSignal,
  observe: Observation,
  trace: PlayerControls["trace"],
  prepare: LevelsMaterializer,
  edition: "static" | "interactive",
) {
  signal.throwIfAborted();
  if (source.kind === "restored") {
    // A grounded bookmark is not an interior survey pose.
    if (source.viewpoint && edition === "static")
      throw new PlayerRefusal("A level cannot restore a ground observer.");
    return source.journal;
  }
  const { request } = source;
  const [installed, recipient] = await Promise.all([
    levelsWorld(edition),
    levelsCapability(prepare, edition),
  ]);
  signal.throwIfAborted();
  const journal = new WorldJournal(playerGenesis(request, installed.metadata.lock), {
    instrumentation: { start: observe },
  });
  const registry = new InstalledLayoutRegistry([recipient], { observe, ...(trace && { trace }) });
  // Re-admission of the verbatim command must reproduce the review at this
  // exact root. A hash check *after* a different publication is too late.
  const result = await registry.handle(journal, request.command, signal, {
    ...journal.snapshot(),
    hash: request.hash,
  });
  if (result.kind !== "Committed") {
    const reason = result.kind === "Unresolved" ? result.reason : result.kind;
    throw new PlayerRefusal("Level not committed (" + reason + "). Check the layout and budget.");
  }
  return journal;
}

/** @param source - A reviewed root request or a restored journal, never both.
 * @param signal - Host lifetime, including asynchronous readback.
 * @param observe - Child spans of this attempt.
 * @param prepare - Whole-assembly build transport for candidate and historical readback.
 * @param trace - Optional bounded decision sink.
 * @returns A single pinned read. The browser has no authority to substitute
 * the original draft, a sample scene or an unrelated saved layout for it. */
export async function receiveLevels(
  source: PlayerSource,
  signal: AbortSignal,
  observe: Observation,
  prepare: LevelsMaterializer,
  trace?: PlayerControls["trace"],
  edition: "static" | "interactive" = "static",
) {
  const journal = await execute(source, signal, observe, trace, prepare, edition);
  const { head, view } = journal.snapshot();
  const current = () => {
    signal.throwIfAborted();
    if (journal.head() !== head || journal.read() !== view)
      throw new PlayerRefusal("The level changed while opening.");
  };
  current();
  const system = await restoreLevels(journal, signal, prepare);
  current();
  if (!system) throw new PlayerRefusal("Could not verify the saved level.");
  const { owner, provenance } = system;
  const binding = view.asset(owner);
  const birth = journal.birthBatch(owner);
  // Continue has a fresh timeline. Only the original publication receipt
  // can bind a display to the command that created the system.
  const receipt =
    provenance.timeline === head.timeline
      ? journal.receipt(provenance.commandId)
      : journal.inheritedReceipt(provenance.timeline, provenance.commandId);
  if (
    !binding ||
    binding.frame !== system.frame ||
    binding.recipe.digest !== system.recipeDigest ||
    !birth ||
    birth.world !== head.world ||
    birth.catalog !== head.catalog ||
    birth.world !== provenance.world ||
    birth.timeline !== provenance.timeline ||
    birth.revision !== provenance.revision ||
    birth.firstSequence !== provenance.firstSequence ||
    receipt?.kind !== "Committed" ||
    receipt.cursor !== provenance.commandCursor ||
    receipt.firstSequence !== birth.firstSequence ||
    receipt.outcome.hash !== birth.outcome.hash ||
    birth.outcome.commandId !== provenance.commandId ||
    (source.kind === "fresh" && receipt.outcome.hash !== source.request.hash)
  )
    throw new PlayerRefusal("Level does not match its original publication.");
  return { journal, head, system, current };
}
export type ReceivedLevels = Awaited<ReturnType<typeof receiveLevels>>;
