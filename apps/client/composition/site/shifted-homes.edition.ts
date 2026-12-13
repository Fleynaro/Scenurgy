import type { SiteEditionLink } from "./editions";

/** Only the exact compiled installation may accept a saved, off-axis
 * assembly. The original centred Fitted dwelling retains its own lock. */
export const shiftedHomesCatalog =
  "24849b02a4cb4f58916a326c93664ba0093e40e0804ee64134c845c8fa1baa56";

/** @returns A matching shell and independent partitions alongside ordinary
 * editor capabilities. The −217 mm local jamb shift is an installation
 * setting; the input supplies neither a provider ID nor a mesh transform. */
export async function loadShiftedHomes() {
  const [{ installPinnedSiteProviders }, { fitEntry }, { offsetPartitions }, { bendSitePack }] =
    await Promise.all([
      import("../site-installation"),
      import("@scenurgy/buildings-pack/fit-out"),
      import("@scenurgy/levels-pack/fit-out"),
      import("@scenurgy/settlement-pack/specialists/input"),
    ]);
  return installPinnedSiteProviders(
    [
      ["orientation", "1.0.0"],
      ["palette", "1.1.0"],
      ["street-fixtures", "1.1.0"],
      ["furnish", "1.0.0"],
      ["props", "1.0.0"],
    ],
    [fitEntry(offsetPartitions, -217), bendSitePack],
  );
}

export default [
  { catalog: shiftedHomesCatalog, load: loadShiftedHomes },
] satisfies readonly SiteEditionLink[];
