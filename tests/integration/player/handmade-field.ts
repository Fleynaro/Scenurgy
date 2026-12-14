import { parseWorldSeed } from "@scenurgy/contracts";
import type { SiteSketch } from "@scenurgy/settlement-pack";

/** Authoring input shared by two independent routes: a visible, ordinary
 * Standard composer and the public gateway. Not a menu entry. No course,
 * channel path, concrete object or place assigned to any role. */
export const valleySeed = parseWorldSeed(725791);
export const valley = {
  size: 27,
  cellSize: 3.73,
  relief: 0.8,
  vegetation: 0.33,
  rivers: 0,
  lakes: 0,
  style: { period: 0.24, richness: 0.57, hue: 79 },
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
  samples: [
    { at: [2, 2], layer: "forest", value: 0.43 },
    { at: [22, 2], layer: "rock", value: 0.61 },
  ],
  features: [
    { id: "creek", kind: "river", zones: ["vale", "reach"], crossing: true },
    {
      id: "wood",
      kind: "forest",
      area: 22,
      near: { feature: "creek", distance: 5 },
      zones: ["vale"],
    },
  ],
  items: [
    {
      id: "roofs",
      form: "shelter",
      zones: ["vale"],
      amount: [2, 3],
      terrain: [
        { kind: "near", feature: "creek", distance: 6 },
        { kind: "near", feature: "wood", distance: 8 },
      ],
    },
    {
      id: "grotto",
      form: "hollow:Subterranean",
      zones: ["vale"],
      terrain: [{ kind: "near", feature: "wood", distance: 2 }],
    },
  ],
  links: [{ from: "roofs", to: "grotto", kind: "connect", via: "creek", distance: 1 }],
} as const satisfies SiteSketch;

/** Reproducible measurement, never an input. A browser run gets a fresh
 * World and timeline but must recover the exact walked survey for this seed. */
export const valleyPlan = "c4630c6e9cbdc33ecc6be363b15d2bfc46d91cd2812ca34f9d512c143231abf8";
