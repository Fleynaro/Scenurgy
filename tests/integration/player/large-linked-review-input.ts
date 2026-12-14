import { author, canonicalJson, parseWorldSeed } from "@scenurgy/contracts";
import { allocatePlayerDraft, playerGenesis } from "@scenurgy/player-sdk";
import type { Cell, SiteSketch, SketchZone } from "@scenurgy/settlement-pack";
import { siteDraft, type SiteInstallation } from "@scenurgy/settlement-pack/specialists";

export const surveyMin = "15.0300000000000000";
export const newReviewHue = 212;
/** @param id - Authored name. @param p - NW station corner. @param q - SE corner. */
const area = (id: string, [x, z]: Cell, [u, v]: Cell): SketchZone => ({
  id,
  vertices: [
    [x, z],
    [u, z],
    [u, v],
    [x, v],
  ],
});

/** @param kit - Active Standard edition. @returns Large legally admitted input with
 * three scoped populations, natural courses, exact exclusion and one surveyed pin. */
export function largeLinkedDraft(kit: SiteInstallation) {
  const context = allocatePlayerDraft(
    parseWorldSeed(21759437),
    "459bd96d-e763-4858-945c-83dfee321e1a",
  );
  const root = playerGenesis(context, kit.metadata.lock);
  const sketch: SiteSketch = {
    size: 43,
    cellSize: 4.7,
    relief: 0,
    vegetation: 0,
    lakes: 0,
    rivers: 0,
    style: { hue: 91, period: 0.74, richness: 0.6 },
    samples: Array.from({ length: 96 }, (_, i) => ({
      at: [27 + (i % 13), 13 + Math.floor(i / 13)],
      layer: i % 2 ? "forest" : "rock",
      value: 0.39,
    })),
    links: [],
    courses: [
      {
        id: "quay",
        layer: "road",
        vertices: [
          [0, 37],
          [38, 37],
        ],
      },
      {
        id: "rill",
        layer: "water",
        vertices: [
          [29, 2],
          [42, 11],
        ],
      },
    ],
    zones: [
      area("lower", [1, 3], [19, 18]),
      area("upper", [25, 22], [41, 36]),
      area("green", [14, 21], [23, 35]),
      ...Array.from({ length: 9 }, (_, i) =>
        area("survey" + String(i), [i, i + 1], [42 - i, 40 - i]),
      ),
    ],
    items: [
      { id: "cottages", form: "house", amount: [3, 3], zones: ["lower"] },
      { id: "north-halls", form: "built:Apartments", amount: [1, 1], zones: ["upper"], floors: 4 },
      { id: "shade", form: "shade", amount: [4, 4], zones: ["green"] },
      { id: "bell", form: "light", pin: [7, 29] },
    ],
  };
  const base = siteDraft(root, sketch);
  const command = canonicalJson({
    ...base,
    shapes: {
      ...base.shapes,
      "survey-footings": { kind: "volume", min: [15.03, -64, 17.21], max: [86.49, 256, 66.96] },
    },
    constraints: [
      ...base.constraints,
      author.require(
        "footing-boundary",
        "site:inside",
        author.ref("cottages"),
        author.shape("survey-footings"),
      ),
    ],
  }).replace("[15.03,-64", "[" + surveyMin + ",-64");
  return { context, root, sketch, command };
}
