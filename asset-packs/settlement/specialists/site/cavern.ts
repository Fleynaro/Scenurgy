import { buildCavern } from "../../builders/site/cavern";
import { inspectCavern } from "../../builders/site/cavern-check";
import type { SiteProviderPack } from "./installation";

/** Additive edition: its explicit physical subtype owns every triangle over
 * the measured interior pad. The historical Explore implementation, archived
 * shells and their catalog lock remain unchanged. No preset name or role ID
 * participates in placement, materialisation or inspection. */
export const cavernSitePack: SiteProviderPack = {
  namespace: "hollow",
  version: "1.0.0",
  symbols: [
    {
      id: "hollow:Subterranean",
      kind: "type",
      label: "Underground exploration",
      parents: ["site:Explore"],
    },
    {
      id: "hollow:Cavern",
      kind: "type",
      label: "Subterranean gallery",
      parents: ["hollow:Subterranean"],
    },
    {
      id: "hollow:cut",
      kind: "provider",
      label: "Excavate a dry chamber",
      outputs: ["hollow:Cavern"],
    },
  ],
  usage: {
    "hollow:Subterranean":
      "Require a real below-ground destination accessible from the surface, leaving the supplied construction open.",
    "hollow:Cavern":
      "Dry graded portal with one sloping approach into a roofed underground chamber; reserve a dry 8 by 15 metre pad or larger. Not a connected multi-room network.",
  },
  recipes: [
    {
      form: "hollow:Cavern",
      type: "hollow:Cavern",
      provider: "hollow:cut",
      version: "1.0.0",
      width: 3,
      depth: 5,
      parcel: { widthM: 8, depthM: 15 },
      floors: 1,
      maxFloors: 1,
      water: false,
      entrance: true,
      useApproach: false,
      groundJoint: "replace-graded-pad/v1",
      services: ["hollow:Subterranean", "site:Explore"],
      build: (s, item, w, d, seed) => {
        buildCavern(s, item, w, d, seed);
      },
      verify: inspectCavern,
    },
  ],
};
