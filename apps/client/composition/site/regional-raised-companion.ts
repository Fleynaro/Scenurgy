import { restoreSite } from "@scenurgy/settlement-pack/specialists";
import { reopenCompanionRoot, type SiteCompanionReader } from "./companion-read";
import { regionalHomeCompanion, regionalRoadCompanions } from "./regional-companion-mesh";
import { readSingleRegionalPair } from "./regional-pair-occupancy";

/** Rebuild the original co-born raised pair with the ordinary checked F11
 * receiver. A camera only chooses whether these confirmed pages are resident.
 * The complete owner/hold census is checked again by openVerifiedCompanion. */
export const readRegionalRaisedCompanions: SiteCompanionReader = async (
  journal,
  kit,
  signal,
  options,
) => {
  const snap = journal.snapshot();
  const current = () =>
    !signal.aborted && journal.head() === snap.head && journal.read() === snap.view;
  if (!options.services || !current()) return;
  const reader = reopenCompanionRoot(journal);
  if (!reader) return;
  const result = await readSingleRegionalPair(reader, kit, options.services, signal);
  if (result.kind !== "Measured" || !current()) return;
  const { pair, roster } = result;
  const { display, native } = pair;
  const page = display.pages.find((p) => p.cell.every((n, axis) => n === display.lotPage[axis]));
  if (!page || page.nativeMm.some((n, axis) => n !== display.lotPageMm[axis])) return;
  const road = regionalRoadCompanions(
    pair.asset,
    result.levels,
    display.contacts,
    display.originMm,
    display.pitchMm,
    display.pages,
  );
  const house = regionalHomeCompanion(
    pair.dwelling.asset,
    native.near,
    native.far,
    native.originMm,
    native.turn,
    page,
    result.plate,
  );
  if (!road || !house || !current()) return;
  const site = await restoreSite(reader, undefined, kit, options.course, options.readback);
  return current()
    ? { site, source: roster.carrier, members: [...road, house], holds: display.claims, current }
    : undefined;
};
