import { siteModule } from "@scenurgy/settlement-pack/manifest";
import type { LayoutDeployment } from "./installed";
import { installation } from "./installed-packs";
import {
  bundledSite,
  densePageAuthorSite,
  mixedFrontageSite,
  siteForLock,
  retainedSites,
  stockSite,
  walkNetworkSite,
} from "./site-installation";
import { walkableRoomsCatalog } from "./site/walkable-rooms.edition";

/** Compose only the authenticated ordinary authoring editions. A packet reader
 * or an optional session requiring its own evidence is not an aggregate writer. */
export default {
  id: "site-deployment",
  requires: ["settlement"],
  async layouts() {
    const [host, active, prior, stock, network, dense, mixed, interiors] = await Promise.all([
      installation.resolve(siteModule),
      bundledSite(),
      retainedSites(),
      stockSite(),
      walkNetworkSite(),
      densePageAuthorSite(),
      mixedFrontageSite(),
      siteForLock(walkableRoomsCatalog),
    ]);
    // The settlement manifest owns the original singleton. Exclude that
    // object only, never an independent capability claiming the same lock.
    return [active, network, dense, mixed, interiors, ...prior]
      .filter((edition) => edition !== stock)
      .map((edition) => host.siteLayoutCapability(edition));
  },
} satisfies LayoutDeployment;
