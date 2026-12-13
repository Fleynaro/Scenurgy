import type { SiteSketch } from "@scenurgy/settlement-pack";

/** @param pitch - Metres per station, not dimensions of a known layout.
 * @returns A dry service goal and neighbouring catchment. Nothing specifies
 * the concrete constructor, entrance, heading or number and shape of branches. */
export function outwash(pitch: number = 4): SiteSketch {
  return {
    size: 28,
    cellSize: pitch,
    relief: 24.5,
    vegetation: 0.69,
    rivers: 0,
    lakes: 0,
    style: { period: 0.28, richness: 0.54, hue: 104 },
    zones: [
      {
        id: "basin",
        vertices: [
          [0, 0],
          [10, 0],
          [11, 10],
          [10, 27],
          [0, 28],
        ],
      },
      {
        id: "spur",
        vertices: [
          [12, 3],
          [26, 1],
          [27, 16],
          [24, 26],
          [12, 23],
        ],
      },
    ],
    features: [
      { id: "stream", kind: "river", zones: ["basin"] },
      {
        id: "grove",
        kind: "forest",
        zones: ["basin"],
        area: 42,
        near: { feature: "stream", distance: 3 },
      },
      { id: "scarp", kind: "rock", zones: ["spur"], area: 24 },
    ],
    samples: [
      { at: [25, 5], layer: "height", value: 0.93 },
      { at: [5, 9], layer: "forest", value: 0.9 },
    ],
    items: [
      {
        id: "caverns",
        form: "karst:UndergroundNetwork",
        uses: ["explore"],
        zones: ["spur"],
        terrain: [{ kind: "apart", feature: "stream", distance: 2 }],
      },
    ],
    links: [],
  };
}
