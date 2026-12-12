import { habitatStation } from "@scenurgy/nature-pack/landscape";
import { siteRoot } from "../../semantics/site-stock";
import type { SiteProviderPack } from "./installation";

/** Explicit installation, not a global switch on older catalog locks.
 * Commands still express ordinary terrain, paint and access constraints. */
export const habitatSitePack: SiteProviderPack = {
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
