import { parseWorldSeed } from "@scenurgy/contracts";
import type { SiteSketch } from "@scenurgy/settlement-pack";

/** Identical required IR and cold native case for the explicit authoring profile.
 * The browser receives only unassigned regions and road coverage on entry. */
export const seed = parseWorldSeed(19323571);
export const suffix = "629593e4-fdd6-459c-af06-7d304e4bfc8c";
export const journey = { course: "stair", first: 3, last: 1 };
export const walk = {
  from: "spring",
  to: "seat",
  kind: "connect" as const,
  distance: 1,
  via: "west",
  along: journey,
};
export const sample: SiteSketch = {
  size: 17,
  cellSize: 1.87,
  style: { period: 0.4, richness: 0.51, hue: 128 },
  relief: 0.65,
  vegetation: 0.28,
  rivers: 0,
  lakes: 0,
  zones: [
    {
      id: "shelf",
      vertices: [
        [3, 2],
        [14, 2],
        [14, 9],
        [11, 9],
        [11, 8],
        [3, 8],
      ],
    },
    {
      id: "gap",
      vertices: [
        [7, 6],
        [10, 6],
        [10, 7],
        [7, 7],
      ],
    },
    {
      id: "turn",
      vertices: [
        [7, 11],
        [10, 11],
        [10, 12],
        [7, 12],
      ],
    },
  ],
  courses: [
    {
      id: "stair",
      layer: "road",
      vertices: [
        [3, 6],
        [5, 6],
        [7, 6],
        [11, 6],
        [13, 6],
      ],
    },
  ],
  samples: Array.from({ length: 17 }, (_, z) =>
    [7, 9].map((x) => ({ at: [x, z] as const, layer: "water" as const, value: 0 })),
  ).flat(),
  features: [{ id: "kelp", kind: "river" }],
  decks: [
    { id: "west", river: "kelp", zones: ["gap", "shelf"] },
    { id: "fan", river: "kelp", zones: ["turn"] },
  ],
  items: [
    { id: "spring", form: "waterSource", pin: [14, 6] },
    { id: "seat", form: "rest", pin: [2, 6] },
  ],
  links: [walk],
};

/** Keep both deck constraints and the original directed walk. The field
 * on the outer mask deliberately disagrees with one point exception. */
export const grove: SiteSketch = {
  ...sample,
  zoneFields: [
    { zone: "shelf", layer: "forest", value: 0 },
    { zone: "gap", layer: "road", value: 1 },
  ],
  samples: [...sample.samples, { at: [4, 3], layer: "forest", value: 0.618 }],
};
