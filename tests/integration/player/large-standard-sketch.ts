import type { Cell, SiteSketch, SketchZone } from "@scenurgy/settlement-pack";

/** @param id - Request-local label. @param a - NW edge. @param b - SE edge.
 * @returns Exact declared polygon, not a placed or rasterized role. */
const region = (id: string, [x, z]: Cell, [u, v]: Cell): SketchZone => ({
  id,
  vertices: [
    [x, z],
    [u, z],
    [u, v],
    [x, v],
  ],
});
export const largeSeed = "672481";
export const updatedHue = 215;
export const paintedEdge: Cell = [0, 0];
/** Wide mixed survey with dense overlap, several unrelated quantitative roles,
 * two public courses and a precise local exception. No pre-enumerated members. */
export const largeSketch: SiteSketch = {
  size: 48,
  cellSize: 3.75,
  style: { hue: 123, period: 0.23, richness: 0.47 },
  relief: 0,
  vegetation: 0,
  rivers: 0,
  lakes: 0,
  links: [],
  zones: [
    region("cottages", [3, 3], [21, 21]),
    region("forest", [26, 10], [43, 27]),
    region("porch", [5, 26], [18, 40]),
    ...Array.from({ length: 11 }, (_, i) => region("survey" + String(i), [i, i], [47 - i, 46 - i])),
  ],
  courses: [
    {
      id: "lane",
      layer: "road",
      vertices: [
        [0, 44],
        [42, 44],
      ],
    },
    {
      id: "rill",
      layer: "water",
      vertices: [
        [27, 1],
        [36, 6],
      ],
    },
  ],
  items: [
    { id: "homeward", form: "house", zones: ["cottages"], amount: [4, 4] },
    { id: "canopy", form: "shade", zones: ["forest"], amount: [5, 5] },
    { id: "rests", form: "bench", zones: ["porch"], amount: [3, 3] },
    { id: "beacon", form: "light", pin: [24, 25] },
  ],
  samples: Array.from({ length: 24 }, (_, i) => ({
    at: [20 + i, 35],
    layer: "forest",
    value: 0.41,
  })),
};
