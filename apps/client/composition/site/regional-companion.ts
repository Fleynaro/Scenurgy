import { canonicalJson } from "@scenurgy/contracts";
import { restoreSite } from "@scenurgy/settlement-pack/specialists";
import { WorldJournal, type WorldGenesis } from "@scenurgy/world";
import type { SiteCompanionReader } from "./companion-read";
import { restoreRegionalLot } from "./regional-lot";
import { retainedRoadForLot } from "./regional-lot-stock";
import { houseRole } from "./regional-lot-binding";
import { regionalHomeCompanion, regionalRoadCompanions } from "./regional-companion-mesh";

/** The regional hold reader historically only opens exact roots. Rebuild
 * precisely the authenticated parent's complete short prefix for its
 * read-only use. Never expose the private journal or rerun a writer. */
function exactParent(journal: WorldJournal) {
  const head = journal.head(),
    p = head.parent;
  if (
    !p ||
    p.revision !== 4 ||
    p.revision !== head.revision ||
    p.nextSequence !== head.nextSequence ||
    p.commandCursor !== head.commandCursor ||
    p.commandCursor > 16 ||
    head.writerEpoch < 2
  )
    return;
  const batches = journal.batches(undefined, 16),
    receipts = journal.commandReceipts(undefined, 16);
  if (
    batches.length !== p.revision ||
    receipts.length !== p.commandCursor ||
    [...batches, ...receipts].some(
      (row) =>
        row.catalog !== head.catalog || row.world !== head.world || row.timeline !== p.timeline,
    )
  )
    return;
  if (
    batches.some((batch) => {
      const terminal = journal.inheritedReceipt(p.timeline, batch.outcome.commandId);
      return (
        terminal?.kind !== "Committed" ||
        !terminal.admission ||
        terminal.firstSequence !== batch.firstSequence ||
        canonicalJson(terminal.outcome) !== canonicalJson(batch.outcome)
      );
    })
  )
    return;
  const genesis: WorldGenesis = {
    world: head.world,
    timeline: p.timeline,
    seed: head.seed,
    catalog: head.catalog,
    writerEpoch: 1,
    revision: 0,
    nextSequence: 1,
  };
  return WorldJournal.recover(genesis, {
    head: { ...genesis, ...p, writerEpoch: head.writerEpoch - 1 },
    batches,
    receipts,
  });
}

/** Trusted archived receiver: both independent native objects plus all of the
 * original held claims. The precise slots are checked by the ordinary F11
 * readers, not recovered from an AABB, camera or preset. */
export const readRegionalCompanions: SiteCompanionReader = async (
  journal,
  kit,
  signal,
  options,
) => {
  const snap = journal.snapshot(),
    current = () => !signal.aborted && journal.head() === snap.head && journal.read() === snap.view;
  if (!options.services || !current()) return;
  const reader = exactParent(journal);
  if (!reader || !current()) return;
  const owner = reader.batchAtRevision(4)?.outcome.bindings[houseRole];
  if (!owner) return;
  const home = await restoreRegionalLot(reader, kit, owner, options.services, signal);
  if (!home || !current()) return;
  const restored = retainedRoadForLot(home.checked);
  if (
    !restored?.roadPages ||
    !restored.roadOriginMm ||
    !restored.roadTiers ||
    !restored.levels ||
    !restored.lotSource ||
    !restored.liveClaims ||
    !current()
  )
    return;
  const { roadPages, roadOriginMm, roadTiers, lotSource } = restored;
  const owned = roadPages.find((p) => p.cell.every((n, axis) => n === lotSource.page[axis]));
  if (!owned || owned.nativeMm.some((n, axis) => n !== lotSource.nativeMm[axis])) return;
  const road = regionalRoadCompanions(
    restored.asset,
    restored.levels,
    roadTiers.map(({ collision }) => collision),
    roadOriginMm,
    lotSource.chart.pitchMm,
    roadPages,
  );
  const house = regionalHomeCompanion(
    home.asset,
    home.checked.near,
    home.checked.far,
    home.checked.originMm,
    home.checked.turn,
    owned,
  );
  if (!road || !house || !current()) return;
  const site = await restoreSite(reader, undefined, kit, options.course, options.readback);
  return current()
    ? {
        site,
        source: restored.witness.owner,
        members: [...road, house],
        holds: restored.liveClaims,
        current,
      }
    : undefined;
};
