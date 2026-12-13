import type { WorldHead, WorldJournal } from "@scenurgy/world";

const selected = new WeakMap<WorldJournal, ReturnType<WorldJournal["snapshot"]>>();

/** Record only the unchanged direct fork returned by trusted checkpoint storage.
 * @param journal - Result of the exact archived replay, not a candidate supplied by a view.
 * @param saved - Header selected by the existing content-addressed checkpoint read.
 * @param timeline - Fresh Continue identity allocated before opening storage. */
export function pinPlayerContinue(journal: WorldJournal, saved: WorldHead, timeline: string) {
  const snapshot = journal.snapshot();
  const { head } = snapshot,
    parent = head.parent;
  if (
    parent?.timeline === saved.timeline &&
    parent.revision === saved.revision &&
    parent.nextSequence === saved.nextSequence &&
    parent.commandCursor === saved.commandCursor &&
    head.timeline === timeline &&
    head.world === saved.world &&
    head.seed === saved.seed &&
    head.catalog === saved.catalog &&
    head.revision === saved.revision &&
    head.nextSequence === saved.nextSequence &&
    head.commandCursor === saved.commandCursor &&
    head.writerEpoch === saved.writerEpoch + 1
  )
    selected.set(journal, snapshot);
}

/** @param journal - Presented branch. @returns Whether it is still the exact
 * untouched selection admitted by Continue. This is not a World writer grant. */
export function currentPlayerContinue(journal: WorldJournal) {
  const snap = selected.get(journal);
  return snap !== undefined && journal.head() === snap.head && journal.read() === snap.view;
}
