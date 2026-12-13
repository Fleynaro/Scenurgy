import { restoreSite } from "@scenurgy/settlement-pack/specialists";
import { reopenCompanionRoot, type SiteCompanionReader } from "./companion-read";
import { regionalRaisedPairCompanions } from "./regional-companion-mesh";
import { restoreSequentialRegions } from "./regional-sequence-read";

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
  const a = regionalRaisedPairCompanions(pairSet.first),
    b = regionalRaisedPairCompanions(pairSet.second);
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
