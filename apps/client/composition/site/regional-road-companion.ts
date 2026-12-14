import { centeredSiteClaimChart } from "@scenurgy/settlement-pack/frontier";
import { restoreSite } from "@scenurgy/settlement-pack/specialists";
import {
  reopenCompanionRoot,
  type SiteCompanionMember,
  type SiteCompanionReader,
} from "./companion-read";
import { regionalRoadCompanions } from "./regional-companion-mesh";
import { archivedNeighborRoadSelection } from "./regional-neighbor-grants";
import { readIndependentlyGrantedRoadPair } from "./regional-split-frontage";

const sides = ["lower", "upper"] as const;

/** Read both positively checked owners from their respective immutable grant
 * births. Display below neither attaches one to the other nor creates another
 * owner: the signed source pages lend the coordinate frame, not authority. */
export const readRegionalRoadCompanions: SiteCompanionReader = async (
  journal,
  kit,
  signal,
  options,
) => {
  const snap = journal.snapshot(),
    current = () => !signal.aborted && journal.head() === snap.head && journal.read() === snap.view;
  if (!options.services || !current()) return;
  const reader = reopenCompanionRoot(journal);
  if (!reader) return;
  const archived = await archivedNeighborRoadSelection(reader, kit, signal);
  if (!archived || !current()) return;
  const pair = await readIndependentlyGrantedRoadPair(
    reader,
    kit,
    archived.policy,
    archived.region,
    options.services,
    signal,
  );
  if (
    !pair ||
    !pair.seam.separatelyTerminated ||
    pair.lower.asset.owner === pair.upper.asset.owner ||
    !current()
  )
    return;
  const site = await restoreSite(reader, undefined, kit, options.course, options.readback);
  const chart = centeredSiteClaimChart(site.plan);
  if (!chart || !current()) return;
  const members: SiteCompanionMember[] = [];
  for (const [index, side] of sides.entries()) {
    const owned = pair[side],
      proof = pair.pages[side],
      [contact] = owned.contacts;
    const terminal = pair.seam.sides[index];
    if (
      !terminal ||
      !contact ||
      owned.contacts.length !== 1 ||
      !owned.levels ||
      !proof.pages.some(
        (page) =>
          page.cell.every((n, axis) => n === terminal.page[axis]) &&
          page.nativeMm.every((n, axis) => n === terminal.nativeMm[axis]) &&
          page.hash === terminal.originalTerrain,
      )
    )
      return;
    // The common native attachment verifier already requires one exact
    // contact digest across both indexed visual tiers of this binding.
    const part = regionalRoadCompanions(
      owned.asset,
      owned.levels,
      [contact, contact],
      proof.originMm,
      chart.pitchMm,
      proof.pages,
    );
    if (!part) return;
    members.push(...part);
  }
  if (new Set(members.map(({ cell }) => cell.join(":"))).size !== members.length || !current())
    return;
  return { site, source: pair.source, members, holds: pair.claims, current };
};
