import type { SiteSketch, SiteStyle, SketchItem } from "@scenurgy/settlement-pack";

/** Fixed survey inputs only. The gross L-shaped site is 340 cells. The
 * second parcel crosses its missing corner, so a named member must satisfy
 * both regions even though each sketch row names only its own region. */
export const marketSeed = 28753497;
export const localFinish: SiteStyle = { period: 0.96, richness: 0.94, hue: 215 };
const cohort: SketchItem = {
  id: "merchants",
  form: "trade",
  zones: ["square"],
  density: [3, 4],
  coverage: [0.1, 0.12],
  include: ["unit"],
};
const local: SketchItem = {
  id: "unit",
  form: "built:Shop",
  zones: ["corner"],
  floors: 3,
};

/** No assigned locations or turns, explicit count, lamp, named road or
 * other authored service. Even this concrete member must supply trade. */
export const uniform: SiteSketch = {
  size: 24,
  cellSize: 5.23,
  relief: 0.63,
  vegetation: 0.22,
  rivers: 0,
  lakes: 0,
  style: { period: 0.12, richness: 0.21, hue: 29 },
  zones: [
    {
      id: "square",
      vertices: [
        [2, 2],
        [22, 2],
        [22, 16],
        [14, 16],
        [14, 21],
        [2, 21],
      ],
    },
    {
      id: "corner",
      vertices: [
        [9, 10],
        [21, 10],
        [21, 20],
        [9, 20],
      ],
    },
  ],
  samples: [
    { at: [16, 18], layer: "rock", value: 0.72 },
    { at: [18, 19], layer: "forest", value: 0.84 },
  ],
  items: [cohort, local],
  links: [],
};
const exception = { ...local, style: localFinish };
export const contrast: SiteSketch = {
  ...uniform,
  items: [cohort, exception],
};

/** Each sibling changes one requirement. An office with the same parcel
 * size is not a merchant, a type cap is hard, and an included concrete
 * member cannot turn off the group's derived service obligations. */
export const contradictions: readonly [string, SiteSketch][] = [
  ["office", { ...contrast, items: [cohort, { ...exception, form: "built:Office" }] }],
  ["shop cap", { ...contrast, limits: [{ form: "built:Shop", max: 0 }] }],
  ["no light", { ...contrast, limits: [{ form: "light", max: 0 }] }],
];
