import type { SiteSketch } from "@scenurgy/settlement-pack";

/** @param canopy - Unpinned ground pressure, not an exact tree count.
 * @param step - Station spacing in metres. @param relief - Free uplift in metres.
 * @returns A sparse valley brief. The survey owns the course, patch locations,
 * individual specimens, species, canopy heights, stone size and slope between pins.
 * The four hand-painted stations are physical exceptions, not object addresses. */
export function natureBrief(canopy: number, step: number, relief: number): SiteSketch {
  return {
    size: 28,
    cellSize: step,
    relief,
    vegetation: canopy,
    rivers: 0,
    lakes: 0,
    style: { period: 0.21, richness: 0.37, hue: 202 },
    zones: [
      {
        id: "vale",
        vertices: [
          [1, 1],
          [25, 3],
          [23, 22],
          [8, 26],
          [1, 14],
        ],
      },
      {
        id: "ridge",
        vertices: [
          [15, 0],
          [28, 0],
          [28, 15],
          [17, 12],
        ],
      },
      {
        id: "glade",
        vertices: [
          [3, 13],
          [16, 15],
          [12, 27],
          [2, 25],
        ],
      },
    ],
    features: [
      { id: "course", kind: "river", zones: ["vale"] },
      {
        id: "copse",
        kind: "forest",
        area: 76,
        zones: ["vale"],
        near: { feature: "course", distance: 3 },
      },
      { id: "scree", kind: "rock", area: 43, zones: ["ridge"] },
      { id: "meadow", kind: "clearing", area: 23, zones: ["glade"] },
    ],
    samples: [
      { at: [25, 3], layer: "rock", value: 0.9125 },
      { at: [25, 3], layer: "height", value: 0.93125 },
      { at: [25, 3], layer: "forest", value: 0 },
      { at: [5, 8], layer: "forest", value: 0.875 },
      { at: [2, 5], layer: "clear", value: 1 },
      { at: [4, 6], layer: "forest", value: 0.17 },
    ],
    items: [],
    links: [],
  };
}
