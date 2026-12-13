import type { SiteProviderPack } from "./installation";
import { buildKarst } from "../../builders/site/karst";
import { inspectKarst } from "../../builders/site/karst-check";

/** Optional owner. The previous dry chamber and stock outline are not
 * aliases: both are still restorable under their original identities.
 * No constructor is activated by title, seed, geography or preset. */
export const karstSitePack: SiteProviderPack = {
  namespace: "karst",
  version: "1.0.0",
  symbols: [
    {
      id: "karst:UndergroundNetwork",
      kind: "type",
      label: "Branching underground exploration",
      parents: ["site:Explore"],
    },
    {
      id: "karst:Karst",
      kind: "type",
      label: "Dry distributary passage system",
      parents: ["karst:UndergroundNetwork"],
    },
    {
      id: "karst:excavate",
      kind: "provider",
      label: "Survey and excavate a branching dry burrow",
      outputs: ["karst:Karst"],
    },
  ],
  usage: {
    "karst:UndergroundNetwork":
      "Require at least two separated underground destinations connected through one dry hillside entrance. Leaves the terrain provider, graph and orientation open.",
    "karst:Karst":
      "One dry graded approach, roofed vestibule and two to five distributary passages. Reserve at least a 25 by 35 metre dry parcel plus a clear approach. Not a flooded or multi-storey route.",
  },
  recipes: [
    {
      form: "karst:Karst",
      type: "karst:Karst",
      provider: "karst:excavate",
      version: "1.0.0",
      width: 5,
      depth: 7,
      parcel: { widthM: 25, depthM: 35 },
      floors: 1,
      maxFloors: 1,
      water: false,
      entrance: true,
      useApproach: false,
      groundJoint: "replace-graded-pad/v1",
      services: ["karst:UndergroundNetwork", "site:Explore"],
      build: (s, item, w, d, seed) => {
        buildKarst(s, item, w, d, seed);
      },
      verify: (item, geometry) => !!inspectKarst(item, geometry),
    },
  ],
};

/** A replacement only on a fresh lock. Branch topology, dry footprint,
 * approach gradient and visibility addresses are inherited, not aliased. */
export const erodedKarstSitePack: SiteProviderPack = {
  ...karstSitePack,
  version: "1.1.0",
  recipes: karstSitePack.recipes.map((recipe) => ({
    ...recipe,
    version: "1.1.0",
    verify: (item, mesh) => !!inspectKarst(item, mesh, "eroded/v1"),
    build(s, item, w, d, seed) {
      buildKarst(s, item, w, d, seed, s.fine ? 16 : 8, "eroded/v1");
    },
  })),
};

/** In a fresh installation, each branch can also erode a distinct
 * longitudinal channel. No command, site tag or old stock is reinterpreted. */
export const incisedKarstSitePack: SiteProviderPack = {
  ...karstSitePack,
  version: "1.2.0",
  recipes: karstSitePack.recipes.map((recipe) => ({
    ...recipe,
    version: "1.2.0",
    verify: (item, mesh) => !!inspectKarst(item, mesh, "incised/v1"),
    build(s, item, w, d, seed) {
      buildKarst(s, item, w, d, seed, s.fine ? 16 : 8, "incised/v1");
    },
  })),
};
