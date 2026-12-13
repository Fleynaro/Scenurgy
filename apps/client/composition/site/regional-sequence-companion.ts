import { restoreSite } from "@scenurgy/settlement-pack/specialists";
import { reopenCompanionRoot, type SiteCompanionReader } from "./companion-read";
import { regionalHomeCompanion, regionalRoadCompanions } from "./regional-companion-mesh";
import { restoreSequentialRegions } from "./regional-sequence-read";

type RetainedPair = NonNullable<Awaited<ReturnType<typeof restoreSequentialRegions>>>["first"];

/** Each already accepted native pair is projected using exact signed page
 * addresses and the existing seam compiler. Never derive a page/owner from
 * the camera, construction bounds or fragment count. */
function fragments(pair: RetainedPair) {
  const { display, native } = pair;
  if (!native.retaining || !pair.levels) return;
  const containingPage = display.pages.find(({ cell }) =>
    cell.every((n, axis) => n === display.lotPage[axis]),
  );
  if (!containingPage || containingPage.nativeMm.some((n, axis) => n !== display.lotPageMm[axis]))
    return;
  const road = regionalRoadCompanions(
    pair.asset,
    pair.levels,
    display.contacts,
    display.originMm,
    display.pitchMm,
    display.pages,
  );
  const home = regionalHomeCompanion(
    pair.dwelling.asset,
    native.near,
    native.far,
    native.originMm,
    native.turn,
    containingPage,
    native.retaining.plate,
  );
  return road && home ? [...road, home] : undefined;
}

/** Ordinary cold Continue with two jointly checked registered groups. No
 * per-group fallback here: invalid native history or an unsupported seam
 * cannot leave a visually partial pair set in the supposedly exact archive. */
export const readSequentialRegionCompanions: SiteCompanionReader = async (
  journal,
  kit,
  signal,
  options,
) => {
  if (!options.services || !journal.head().parent) return;
  const pairSet = await restoreSequentialRegions(journal, kit, options.services, signal);
  if (!pairSet?.current()) return;
  const a = fragments(pairSet.first),
    b = fragments(pairSet.second);
  if (!a || !b || !pairSet.current()) return;
  const original = reopenCompanionRoot(journal);
  if (!original) return;
  const site = await restoreSite(original, undefined, kit, options.course, options.readback);
  return pairSet.current()
    ? {
        site,
        source: pairSet.originalGround,
        members: [...a, ...b],
        holds: [...pairSet.first.display.claims, ...pairSet.second.display.claims],
        current: () => pairSet.current(),
      }
    : undefined;
};
