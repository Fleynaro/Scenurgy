import { author } from "@scenurgy/contracts";
import type { SiteSketch } from "@scenurgy/settlement-pack";

// Independent input: a notched outer district, triangular spur on the central
// crossing strip, and a signed northern district with exactly two dwellings.
// Only the public labels and roles are named. No pose, asset or river course.
export const manual: SiteSketch = {
  size: 23,
  cellSize: 4.5,
  style: { period: 0.52, richness: 0.46, hue: 204 },
  rivers: 0,
  lakes: 0,
  relief: 1.7,
  vegetation: 0.35,
  zones: [
    {
      id: "rise",
      vertices: [
        [1, 1],
        [16, 1],
        [20, 5],
        [22, 10],
        [20, 20],
        [13, 19],
        [10, 22],
        [2, 20],
        [3, 12],
      ],
    },
    {
      id: "reach",
      vertices: [
        [6, 5],
        [18, 8],
        [17, 16],
        [13, 14],
        [9, 18],
        [6, 12],
      ],
    },
  ],
  courses: [
    {
      id: "bend",
      layer: "road",
      vertices: [
        [9, 3],
        [11, 3],
        [11, 0],
      ],
    },
  ],
  samples: [
    { at: [0, 3], layer: "rock", value: 0.61 },
    { at: [1, 3], layer: "rock", value: 0.61 },
    { at: [0, 4], layer: "rock", value: 0.61 },
    { at: [1, 4], layer: "rock", value: 0.61 },
  ],
  features: [
    { id: "tarn", kind: "river", zones: ["rise", "reach"], crossing: true },
    {
      id: "green",
      kind: "clearing",
      area: 11,
      zones: ["rise"],
      near: { feature: "tarn", distance: 2 },
    },
  ],
  items: [
    {
      id: "fair",
      form: "trade",
      zones: ["rise"],
      terrain: [{ kind: "near", feature: "green", distance: 7 }],
      style: { period: 0.52, richness: 0.46, hue: 46 },
    },
    { id: "inn", form: "shelter", zones: ["rise"] },
  ],
  links: [{ kind: "connect", from: "fair", to: "inn", via: "tarn", distance: 1 }],
  frontages: [
    {
      id: "north",
      type: "built:Housing",
      min: [1, -47],
      end: [21, -4],
      count: [2, 2],
      floors: [1, 1],
      style: { period: 0.15, richness: 0.53, hue: 65 },
    },
  ],
};

// Scripted compact reply: one rectangle, partial finish, implicit link
// distance, and no fields for extra lakes or rivers. Deliberately do not
// spread the form object. It must be possible to obtain the same target
// without sharing the encoder's expansion of any of these features.
export const small = {
  size: 23,
  cellSize: 4.5,
  style: { period: 0.52, richness: 0.46, hue: 204 },
  relief: 1.7,
  vegetation: 0.35,
  samples: [{ layer: "rock", at: [0, 3], fillTo: [1, 4], value: 0.61 }],
  zones: [
    {
      id: "rise",
      vertices: [
        [1, 1],
        [16, 1],
        [20, 5],
        [22, 10],
        [20, 20],
        [13, 19],
        [10, 22],
        [2, 20],
        [3, 12],
      ],
    },
    {
      id: "reach",
      vertices: [
        [6, 5],
        [18, 8],
        [17, 16],
        [13, 14],
        [9, 18],
        [6, 12],
      ],
    },
  ],
  courses: [
    {
      id: "bend",
      layer: "road",
      vertices: [
        [9, 3],
        [11, 3],
        [11, 0],
      ],
    },
  ],
  frontages: [
    {
      id: "north",
      type: "built:Housing",
      min: [1, -47],
      end: [21, -4],
      count: [2, 2],
      floors: [1, 1],
      style: { period: 0.15, richness: 0.53, hue: 65 },
    },
  ],
  features: [
    { id: "tarn", kind: "river", zones: ["rise", "reach"], crossing: true },
    {
      id: "green",
      kind: "clearing",
      area: 11,
      zones: ["rise"],
      near: { feature: "tarn", distance: 2 },
    },
  ],
  items: [
    {
      id: "fair",
      form: "trade",
      style: { hue: 46 },
      zones: ["rise"],
      terrain: [{ feature: "green", kind: "near", distance: 7 }],
    },
    { id: "inn", form: "shelter", zones: ["rise"] },
  ],
  links: [{ kind: "connect", from: "fair", to: "inn", via: "tarn" }],
};

// Independent Director units: contours use metric edges, line samples are
// metric centres, the field remains in lattice coordinates and the signed
// volume extends the outer scope north, not the size of the working survey.
const fair = { ref: "fair" },
  inn = { ref: "inn" },
  rise = { shape: "zone.rise" };
export const director = {
  extent: { min: [0, -64, -211.5], max: [103.5, 256, 103.5], unit: "m" },
  entities: [
    { id: "fair", type: "site:Trade", reuse: "new" },
    { id: "inn", type: "site:Shelter", reuse: "new" },
  ],
  shapes: {
    "zone.rise": {
      kind: "region",
      vertices: [
        [4.5, 4.5],
        [72, 4.5],
        [90, 22.5],
        [99, 45],
        [90, 90],
        [58.5, 85.5],
        [45, 99],
        [9, 90],
        [13.5, 54],
      ],
    },
    "zone.reach": {
      kind: "region",
      vertices: [
        [27, 22.5],
        [81, 36],
        [76.5, 72],
        [58.5, 63],
        [40.5, 81],
        [27, 54],
      ],
    },
    "course.bend": {
      kind: "path",
      vertices: [
        [42.75, 15.75],
        [51.75, 15.75],
        [51.75, 2.25],
      ],
    },
    rock: {
      kind: "field",
      channel: "site:paint.rock",
      bounds: [0, 0, 23, 23],
      origin: [0, 0],
      cellSize: 4.5,
      unit: "1",
      interpolation: "cellConstant",
      samples: [
        [0, 3, 0.61],
        [1, 3, 0.61],
        [0, 4, 0.61],
        [1, 4, 0.61],
      ],
    },
    frontage0: { kind: "volume", min: [4.5, -64, -211.5], max: [94.5, 256, -18] },
  },
  constraints: [
    author.require("ground", "site:provide.surface"),
    author.require("spacing", "site:resolution", 4.5),
    author.require("land", "site:land", 1.7, 0.35, 0, 0),
    author.require("style", "site:palette", 0.52, 0.46, 204),
    author.require("course.bend", "site:course", { shape: "course.bend" }, "road"),
    author.require("field.rock", "site:paint", { shape: "rock" }),
    author.require("feature.0", "site:feature", "tarn", "river"),
    author.require("feature.0.zone.0", "district:cross", "tarn", rise),
    author.require("feature.0.zone.1", "district:cross", "tarn", { shape: "zone.reach" }),
    author.require("feature.1", "site:feature", "green", "clearing"),
    author.require("feature.1.zone.0", "district:contains", "green", rise),
    author.require("feature.1.area", "site:area", "green", 11),
    author.require("feature.1.near", "site:featureNear", "green", "tarn", 2),
    author.require("coverage.0.0", "site:by", fair, "green", 7),
    author.require("inside.0.0", "site:inside", fair, rise),
    author.require("style0", "site:finish", fair, 0.52, 0.46, 46),
    author.require("inside.1.0", "site:inside", inn, rise),
    author.require("link0", "traverse:via", fair, inn, "tarn"),
    author.require("surveySide", "regional:survey", 23),
    author.require(
      "frontage0",
      "regional:frontage",
      "north",
      "built:Housing",
      { shape: "frontage0" },
      2,
      2,
    ),
    author.require("frontage0Levels", "regional:levels", "north", 1, 1),
    author.require("frontage0Palette", "regional:palette", "north", 0.15, 0.53, 65),
  ],
};
