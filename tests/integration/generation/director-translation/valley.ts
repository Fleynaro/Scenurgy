import { author } from "@scenurgy/contracts";

// Three renderings of one request, not three encodings produced by reading
// back the same sketch. In particular the metric contours are written out
// separately: 3.73m spans are not generally exact in binary64.
export const brief = [
  "27×27 по 3.73 м, рельеф 0.8, зелень 0.33, эпоха 0.24, отделка 0.57, тон 79.",
  "Вершины vale: 2,3 21,2 25,12 21,23 11,25 3,20 1,12; reach: 6,10 14,6 20,9 18,19 11,16 7,19.",
  "Клетка 2,2 лес 0.43; 22,2 камень 0.61.",
  "Река creek, мост в пересечении областей. В vale: лес wood на 22 клетки не дальше 5 от реки;",
  "2–3 жилья roofs до 6 от реки и до 8 от леса; природная пещера grotto до 2 от леса.",
  "От каждого жилья нужна тропа в пещеру через этот мост. Места выбери сам.",
].join(" ");

// No rivers/lakes counters or link distance: the compact codec supplies
// ordinary zeros and the pedestrian adjacency grant, not an extra channel.
export const compact = {
  size: 27,
  cellSize: 3.73,
  relief: 0.8,
  vegetation: 0.33,
  style: { period: 0.24, richness: 0.57, hue: 79 },
  samples: [
    { layer: "forest", at: [2, 2], value: 0.43 },
    { layer: "rock", at: [22, 2], value: 0.61 },
  ],
  zones: [
    {
      id: "vale",
      vertices: [
        [2, 3],
        [21, 2],
        [25, 12],
        [21, 23],
        [11, 25],
        [3, 20],
        [1, 12],
      ],
    },
    {
      id: "reach",
      vertices: [
        [6, 10],
        [14, 6],
        [20, 9],
        [18, 19],
        [11, 16],
        [7, 19],
      ],
    },
  ],
  features: [
    { kind: "river", id: "creek", crossing: true, zones: ["vale", "reach"] },
    {
      kind: "forest",
      id: "wood",
      area: 22,
      zones: ["vale"],
      near: { feature: "creek", distance: 5 },
    },
  ],
  items: [
    {
      form: "shelter",
      id: "roofs",
      amount: [2, 3],
      zones: ["vale"],
      terrain: [
        { kind: "near", feature: "creek", distance: 6 },
        { kind: "near", feature: "wood", distance: 8 },
      ],
    },
    {
      form: "hollow:Subterranean",
      id: "grotto",
      zones: ["vale"],
      terrain: [{ kind: "near", feature: "wood", distance: 2 }],
    },
  ],
  links: [{ kind: "connect", from: "roofs", to: "grotto", via: "creek" }],
};

const outer = { shape: "zone.vale" },
  homes = { ref: "roofs" },
  cave = { ref: "grotto" };
const stamp = {
  kind: "field",
  bounds: [0, 0, 27, 27],
  origin: [0, 0],
  unit: "1",
  cellSize: 3.73,
  interpolation: "cellConstant",
};
export const metric = {
  extent: { min: [0, -64, 0], max: [100.71, 256, 100.71], unit: "m" },
  entities: [
    { id: "roofs", type: "site:Shelter", reuse: "new" },
    { id: "grotto", type: "hollow:Subterranean", reuse: "new" },
  ],
  shapes: {
    "zone.vale": {
      kind: "region",
      vertices: [
        [7.46, 11.19],
        [78.33, 7.46],
        [93.25, 44.76],
        [78.33, 85.79],
        [41.03, 93.25],
        [11.19, 74.6],
        [3.73, 44.76],
      ],
    },
    "zone.reach": {
      kind: "region",
      vertices: [
        [22.38, 37.3],
        [52.22, 22.38],
        [74.6, 33.57],
        [67.14, 70.87],
        [41.03, 59.68],
        [26.11, 70.87],
      ],
    },
    forest: { ...stamp, channel: "site:paint.forest", samples: [[2, 2, 0.43]] },
    rock: { ...stamp, channel: "site:paint.rock", samples: [[22, 2, 0.61]] },
  },
  constraints: [
    author.require("ground", "site:provide.surface"),
    author.require("spacing", "site:resolution", 3.73),
    author.require("land", "site:land", 0.8, 0.33, 0, 0),
    author.require("style", "site:palette", 0.24, 0.57, 79),
    author.require("field.forest", "site:paint", { shape: "forest" }),
    author.require("field.rock", "site:paint", { shape: "rock" }),
    author.require("feature.0", "site:feature", "creek", "river"),
    author.require("feature.0.zone.0", "district:cross", "creek", outer),
    author.require("feature.0.zone.1", "district:cross", "creek", { shape: "zone.reach" }),
    author.require("feature.1", "site:feature", "wood", "forest"),
    author.require("feature.1.zone.0", "district:contains", "wood", outer),
    author.require("feature.1.area", "site:area", "wood", 22),
    author.require("feature.1.near", "site:featureNear", "wood", "creek", 5),
    author.require("count.0", "site:count", homes, 2, 3),
    author.require("coverage.0.0", "site:by", homes, "creek", 6),
    author.require("coverage.0.1", "site:by", homes, "wood", 8),
    author.require("inside.0.0", "site:inside", homes, outer),
    author.require("coverage.1.0", "site:by", cave, "wood", 2),
    author.require("inside.1.0", "site:inside", cave, outer),
    author.require("link0", "traverse:via", homes, cave, "creek"),
  ],
};
