import { restoreSite } from "@scenurgy/settlement-pack/specialists";
import { reopenCompanionRoot, type SiteCompanionReader } from "./companion-read";
import { restoreRegionalLot } from "./regional-lot";
import { retainedRoadForLot } from "./regional-lot-stock";
import { houseRole } from "./regional-lot-binding";
import { regionalHomeCompanion, regionalRoadCompanions } from "./regional-companion-mesh";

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
  const reader = reopenCompanionRoot(journal);
  if (reader?.head().revision !== 4 || !current()) return;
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
