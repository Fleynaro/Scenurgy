import { habitatStation } from "@scenurgy/nature-pack/landscape";
import { siteRoot } from "../../semantics/site-stock";
import type { SiteProviderPack } from "./installation";

/** Original 1.0 profile. Its provider and height samples are sufficient for
 * historical replay; there was no plant or shoreline finish in that edition. */
export const basinSitePack: SiteProviderPack = {
  namespace: "habitat",
  version: "1.0.0",
  symbols: [
    {
      id: "habitat:basin",
      kind: "provider",
      label: "Watershed relief and cover",
      outputs: [siteRoot],
    },
  ],
  recipes: [],
  landscape: { provider: "habitat:basin", version: "1.0.0", sample: habitatStation },
};

/** New explicit installation, never an in-place edit of the old catalog. */
export const habitatSitePack: SiteProviderPack = {
  ...basinSitePack,
  version: "1.1.0",
  landscape: {
    provider: "habitat:basin",
    version: "1.1.0",
    sample: habitatStation,
    finish: "woodland/v1",
  },
};
