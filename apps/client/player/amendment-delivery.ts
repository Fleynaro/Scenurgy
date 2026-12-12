import type { DurableId } from "@scenurgy/contracts";
import type { PlayerDelivery, ReviewedPlayerRequest } from "@scenurgy/player-sdk";
import type { WorldHead, WorldJournal } from "@scenurgy/world";

/** Match the exact root writer independently of a closed receipt's cursor. */
function sameWriter(a: WorldHead, b: WorldHead) {
  return (
    !a.parent &&
    !b.parent &&
    a.world === b.world &&
    a.timeline === b.timeline &&
    a.catalog === b.catalog &&
    a.writerEpoch === b.writerEpoch
  );
}

/** @param journal - Exact live authoring root. @param before - Original issued
 * review snapshot. @param session - Outer root owns verified re-display.
 * @param command - Exact approved command ID. @param request - Its inert
 * Player review. @param reason - Bounded author-facing refusal.
 * @returns A one-shot render handoff only after verifying the actual command
 * receipt or a genuinely unchanged and saveable World. This port cannot write. */
export function completeSiteAmendment(
  journal: WorldJournal,
  before: ReturnType<WorldJournal["snapshot"]>,
  session: AbortSignal,
  command: DurableId,
  request: ReviewedPlayerRequest,
  reason: string,
): PlayerDelivery {
  const stale = { kind: "Stale" } as const;
  const { head, view } = before;
  // The durable terminal wins even if the UI stopped during publication.
  // A busy or retired claim is never assumed to be saveable.
  const bound = journal.snapshot();
  const receipt = journal.receipt(command);
  if (session.aborted || !sameWriter(head, bound.head)) return stale;
  if (
    receipt &&
    (receipt.world !== head.world ||
      receipt.timeline !== head.timeline ||
      receipt.catalog !== head.catalog ||
      receipt.writerEpoch !== head.writerEpoch ||
      receipt.outcome.hash !== request.hash ||
      receipt.cursor !== head.commandCursor + 1 ||
      receipt.cursor !== bound.head.commandCursor)
  )
    return stale;
  if (receipt?.kind === "Committed") {
    if (
      receipt.outcome.revision !== head.revision + 1 ||
      receipt.outcome.revision !== bound.head.revision ||
      !receipt.firstSequence
    )
      return stale;
  } else if (
    bound.view !== view ||
    bound.head.revision !== head.revision ||
    bound.head.nextSequence !== head.nextSequence ||
    (!receipt && bound.head !== head)
  )
    return stale;
  try {
    journal.captureRootCheckpoint();
  } catch {
    return stale;
  }
  const current = () =>
    !session.aborted &&
    journal.head() === bound.head &&
    journal.read() === bound.view &&
    journal.receipt(command) === receipt;
  let opening = false,
    installed = false;
  // The shell retires the old view before this runs. Only the outer session
  // still owns activation, and it cannot resubmit the installed command.
  const display: Extract<PlayerDelivery, { kind: "Committed" }>["display"] = async (open) => {
    if (opening || installed || !current()) throw Error("Retired Site amendment delivery");
    opening = true;
    try {
      const next = await open();
      if (next.journal !== journal || !current()) {
        next.dispose();
        throw Error("Site changed during amendment activation");
      }
      installed = true;
      return next;
    } finally {
      opening = false;
    }
  };
  return receipt?.kind === "Committed"
    ? { kind: "Committed", display }
    : { kind: "Refused", reason, display };
}
