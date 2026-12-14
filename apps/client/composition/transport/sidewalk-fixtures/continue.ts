import { restoreSite } from "@scenurgy/settlement-pack/specialists";
import type { SiteCompanionReader } from "../../site/companion-read";
import { sidewalkFenceCatalog, sidewalkFixtureEdition } from "../../site/sidewalk-fixtures.edition";
import { fixturePageLimit } from "./contract";
import { fixtureSitePrefix } from "./custody";
import { restoreSidewalkFixtures } from "./index";

/** Same verified first survey and ordinary F11 append as the authoring path,
 * delivered without another solve, a blanket foreign-owner exemption, or a
 * mutable handle to the first-survey journal. */
export const readSidewalkCompanions: SiteCompanionReader = async (
  journal,
  kit,
  signal,
  options,
) => {
  const snap = journal.snapshot();
  const current = () =>
    !signal.aborted && journal.head() === snap.head && journal.read() === snap.view;
  // Prior editions only read Continue forks. This specific live display
  // also reconstructs the already committed second batch, never a writer.
  if (
    snap.head.parent
      ? snap.head.parent.revision !== snap.head.revision
      : snap.head.catalog !== sidewalkFenceCatalog || snap.head.revision !== 2
  )
    return;
  const bodies = snap.head.revision === 1 ? [] : await restoreSidewalkFixtures(journal, signal);
  if (!bodies || !current()) return;
  const prefix = fixtureSitePrefix(
    journal,
    snap,
    bodies.map(({ asset }) => asset.owner),
  );
  if (!prefix || !current()) return;
  const site = await restoreSite(prefix.source, undefined, kit, options.course, options.readback);
  return current()
    ? {
        site,
        source: prefix.surface.owner,
        current,
        nativePageLimit: fixturePageLimit(sidewalkFixtureEdition(kit.metadata.lock) ?? 1),
        members: bodies.map(({ asset, measured, chargedBytes }) => ({
          asset,
          cell: measured.source.page,
          native: measured.native,
          bytes: chargedBytes,
        })),
      }
    : undefined;
};
