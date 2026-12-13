import { siteRoot } from "@scenurgy/settlement-pack";
import { restoreSite, siteFrame } from "@scenurgy/settlement-pack/specialists";
import { routeConnect } from "../transport/native-connect-contract";
import { reopenCompanionRoot, type SiteCompanionReader } from "./companion-read";
import { regionalHomeCompanion, regionalRoadCompanions } from "./regional-companion-mesh";
import { houseRole } from "./regional-lot-binding";
import { restoreRegionalRaisedPair } from "./regional-pair";
import { retainedRegionalPairEdition } from "./regional-pair-profile";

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
  const [carrier, extra] = snap.view.byType(siteRoot, undefined, 2);
  if (!carrier || carrier.status !== "live" || extra) return;
  // These are ordinary live bindings, not IDs selected by viewport position.
  // Check a strict census before requesting expensive terrain and stock.
  const { assets } = snap.view.occupancy(siteFrame, 100);
  const [a, b, other] = assets.filter(({ owner }) => owner !== carrier.id);
  if (assets.length !== 3 || !a || !b || other) return;
  const born = reader.birthBatch(a.owner);
  if (!born || reader.birthBatch(b.owner) !== born) return;
  const roadId = born.outcome.bindings[routeConnect.role],
    houseId = born.outcome.bindings[houseRole];
  if (
    !roadId ||
    !houseId ||
    roadId === houseId ||
    ![a.owner, b.owner].includes(roadId) ||
    ![a.owner, b.owner].includes(houseId) ||
    !born.events.some(
      (event) =>
        event.kind === "Constraint.Append" &&
        event.constraint.owner === carrier.id &&
        event.constraint.data.edition === retainedRegionalPairEdition,
    )
  )
    return;
  const pair = await restoreRegionalRaisedPair(reader, kit, houseId, options.services, signal);
  if (
    !pair?.native.retaining ||
    !pair.levels ||
    pair.asset.owner !== roadId ||
    pair.dwelling.asset.owner !== houseId ||
    pair.witness.owner !== carrier.id ||
    !current()
  )
    return;
  const { display, native } = pair;
  const page = display.pages.find((p) => p.cell.every((n, axis) => n === display.lotPage[axis]));
  if (!page || page.nativeMm.some((n, axis) => n !== display.lotPageMm[axis])) return;
  const road = regionalRoadCompanions(
    pair.asset,
    pair.levels,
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
    pair.native.retaining.plate,
  );
  if (!road || !house || !current()) return;
  const site = await restoreSite(reader, undefined, kit, options.course, options.readback);
  return current()
    ? { site, source: carrier.id, members: [...road, house], holds: display.claims, current }
    : undefined;
};
