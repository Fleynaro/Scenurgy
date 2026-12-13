import type { SiteSketch } from "@scenurgy/settlement-pack";

/** @param canopy - Unpinned vegetation pressure. @param pitch - Spacing in metres.
 * @param relief - Uplift range in metres.
 * @returns A paired basin survey. Neither lake is painted pixel by pixel. Their
 * placement and extent, the shape of the nearby woods, individual occupants
 * and the continuation outside these oblique outlines are solver decisions.
 * The odd width cuts through the middle of a signed page on both positive axes. */
export function basinBrief(canopy: number, pitch: number, relief: number): SiteSketch {
  return {
    size: 27,
    cellSize: pitch,
    relief,
    vegetation: canopy,
    rivers: 0,
    lakes: 0,
    style: { period: 0.34, richness: 0.48, hue: 51 },
    zones: [
      {
        id: "west",
        vertices: [
          [1, 4],
          [10, 4],
          [11, 12],
          [2, 13],
        ],
      },
      {
        id: "east",
        vertices: [
          [15, 14],
          [24, 12],
          [25, 23],
          [14, 24],
        ],
      },
      {
        id: "woods",
        vertices: [
          [0, 2],
          [14, 3],
          [11, 23],
          [0, 27],
        ],
      },
      {
        id: "wind",
        vertices: [
          [12, 0],
          [27, 0],
          [27, 12],
          [17, 12],
        ],
      },
      {
        id: "lee",
        vertices: [
          [0, 18],
          [13, 20],
          [12, 27],
          [0, 27],
        ],
      },
    ],
    features: [
      { id: "lower", kind: "lake", zones: ["west"] },
      { id: "upper", kind: "lake", zones: ["east"] },
      {
        id: "timber",
        kind: "forest",
        area: 73,
        zones: ["woods"],
        near: { feature: "lower", distance: 2 },
      },
      { id: "stone", kind: "rock", area: 46, zones: ["wind"] },
      { id: "open", kind: "clearing", area: 19, zones: ["lee"] },
    ],
    samples: [
      { at: [20, 3], layer: "height", value: 0.94 },
      { at: [20, 3], layer: "rock", value: 0.88 },
      { at: [20, 3], layer: "forest", value: 0 },
      { at: [12, 11], layer: "water", value: 0 },
      { at: [12, 11], layer: "clear", value: 1 },
      { at: [0, 17], layer: "forest", value: 0.93 },
      { at: [7, 24], layer: "forest", value: 0.09 },
    ],
    items: [],
    links: [],
  };
}
