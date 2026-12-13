import { canonicalJson, type DurableId } from "@scenurgy/contracts";
import { siteRoot } from "@scenurgy/settlement-pack";
import { siteFrame } from "@scenurgy/settlement-pack/specialists";
import { WorldJournal, type EventBatch, type WorldGenesis } from "@scenurgy/world";
import type { GenerationSnapshot } from "@scenurgy/generation";

/** @param journal - Original or recovered journal. @param birth - Exact event batch.
 * @returns Its genuine gateway receipt, not a legacy receipt synthesized from events. */
export function admittedBirth(journal: WorldJournal, birth: EventBatch) {
  const terminal =
    journal.head().timeline === birth.timeline
      ? journal.receipt(birth.outcome.commandId)
      : journal.inheritedReceipt(birth.timeline, birth.outcome.commandId);
  if (
    terminal?.kind === "Committed" &&
    terminal.admission?.normalizerVersion === 1 &&
    terminal.world === birth.world &&
    terminal.timeline === birth.timeline &&
    terminal.catalog === birth.catalog &&
    terminal.writerEpoch === birth.writerEpoch &&
    terminal.firstSequence === birth.firstSequence &&
    terminal.cursor <= journal.head().commandCursor &&
    canonicalJson(terminal.outcome) === canonicalJson(birth.outcome)
  )
    return terminal;
  return undefined;
}

/** @param journal - Exact live or cold writer, never supplied by a requirement.
 * @param snapshot - Head and view captured at the ordinary boundary.
 * @param after - Complete candidate owner set, supplied only on the exact cold two-batch path.
 * @returns A private first-survey projection at verified admission. Its authority
 * does not transfer to the live view. Any unknown body, reserve, or unbound
 * second birth refuses the entire scope; no ignored-owner list is used. */
export function fixtureSitePrefix(
  journal: WorldJournal,
  snapshot: GenerationSnapshot,
  after: readonly DurableId[] = [],
) {
  const { head, view } = snapshot;
  if (
    journal.head() !== head ||
    journal.read() !== view ||
    head.revision !== (after.length ? 2 : 1) ||
    (head.parent && head.parent.revision !== head.revision)
  )
    return;
  const [root, other] = view.byType(siteRoot, undefined, 2);
  const surface = root && view.asset(root.id);
  const first = journal.batchAtRevision(1);
  if (
    !first ||
    !surface ||
    other ||
    root.status !== "live" ||
    first.priorRevision !== 0 ||
    first.firstSequence !== 1 ||
    first.catalog !== head.catalog ||
    first.world !== head.world ||
    journal.birthBatch(surface.owner) !== first ||
    surface.frame !== siteFrame
  )
    return;
  const receipt = admittedBirth(journal, first);
  if (receipt?.cursor !== 1) return;
  const expected = new Set(after);
  for (const e of first.events) {
    if (e.kind !== "Asset.Bind") continue;
    const original = view.asset(e.binding.owner);
    if (
      !original ||
      original.recipe.digest !== e.binding.recipe.digest ||
      original.frame !== e.binding.frame ||
      canonicalJson(original.pose) !== canonicalJson(e.binding.pose) ||
      view.entity(original.owner)?.status !== "live"
    )
      return;
    if (original.frame === siteFrame) expected.add(original.owner);
  }
  const census = view.occupancy(siteFrame, 100);
  if (
    census.reservations.length ||
    census.assets.length !== expected.size ||
    census.assets.some(({ owner }) => !expected.has(owner) || view.entity(owner)?.status !== "live")
  )
    return;
  const genesis: WorldGenesis = {
    world: first.world,
    timeline: first.timeline,
    seed: head.seed,
    catalog: first.catalog,
    revision: 0,
    nextSequence: 1,
    writerEpoch: first.writerEpoch,
  };
  // At cold read only this local projection reaches restoreSite. Never use it
  // to award the writer grant: publication is fenced to the real journal.
  const source =
    head.revision === 1 && !head.parent
      ? journal
      : WorldJournal.recover(genesis, {
          head: { ...genesis, revision: 1, nextSequence: first.nextSequence, commandCursor: 1 },
          batches: [first],
          receipts: [receipt],
        });
  return {
    source,
    surface,
    originalOwners: census.assets
      .filter(({ owner }) => !after.includes(owner))
      .map(({ owner }) => owner),
  };
}
