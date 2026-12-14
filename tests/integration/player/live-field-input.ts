import { parseWorldSeed } from "@scenurgy/contracts";
import type { SiteSketch } from "@scenurgy/settlement-pack";

export const treeSeed = parseWorldSeed(62141309);
export const nonce = "07426053-7138-477b-b848-38eb6fb629ce";
export const clearing: SiteSketch = {
  size: 17,
  cellSize: 2.63,
  relief: 0.8,
  vegetation: 0.28,
  rivers: 0,
  lakes: 0,
  style: { period: 0.42, richness: 0.71, hue: 226 },
  zones: [
    {
      id: "cape",
      vertices: [
        [1, 1],
        [15, 1],
        [15, 8],
        [10, 8],
        [10, 15],
        [1, 15],
      ],
    },
    {
      id: "yard",
      vertices: [
        [3, 6],
        [8, 6],
        [8, 12],
        [3, 12],
      ],
    },
  ],
  zoneFields: [
    { zone: "cape", layer: "forest", value: 0.3141592653589793 },
    { zone: "cape", layer: "height", value: 0.35 },
    { zone: "yard", layer: "forest", value: 0 },
  ],
  samples: [{ at: [4, 8], layer: "forest", value: 0.67 }],
  items: [{ id: "service", form: "light", zones: ["cape"] }],
  links: [],
};
