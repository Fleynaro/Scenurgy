import type { SiteSketch } from "@scenurgy/settlement-pack";
import type { FrontageZone } from "@scenurgy/settlement-pack/frontier";

/** @param south - Rotate into the independently sampled southern district.
 * @param reverse - Reverse the presentation of the two hard stations.
 * @param inset - Distance of the nearest marked station from the survey edge.
 * @returns Disclosed dry controls only. No baked alignments, stock choices
 * or witness data. The real World derives its own effective placement seed. */
export function connectorGoal(south = false, reverse = false, inset = 1) {
  const zone: FrontageZone = {
    id: "highland",
    type: "site:Shelter",
    min: south ? [-54, 17] : [-26, -54],
    end: south ? [13, 41] : [-3, 13],
    count: [9, 10],
  };
  const sketch = {
    size: 15,
    cellSize: 4.3,
    relief: 1.2,
    vegetation: 0.4,
    lakes: 0,
    rivers: 0,
    style: { hue: 40, period: 0.4, richness: 0.62 },
    samples: (reverse ? [inset + 1, inset] : [inset, inset + 1]).map((i) => ({
      at: south ? [7, 14 - i] : [i, 7],
      layer: "road",
      value: 1,
    })),
    items: [],
    links: [],
    frontages: [zone],
  } satisfies SiteSketch;
  return { seed: south ? 202512 : 127, zone, sketch };
}
