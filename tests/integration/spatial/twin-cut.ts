import { author, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import type { Cell, SiteSample, SiteSketch } from "@scenurgy/settlement-pack";
import { siteDraft } from "@scenurgy/settlement-pack/specialists";

/** A and B are separate obligations, not a retry ladder. The 0 variants remove
 * only the two proposed service predicates, leaving both old capacity demands.
 * Frozen against 6f6b827 before any planning request or supplier selection. */
export type TwinTrial = "A" | "B" | "A0" | "B0";

const box = (id: string, x: number, z: number, endX: number, endZ: number) => ({
  id,
  vertices: [
    [x, z],
    [endX, z],
    [endX, endZ],
    [x, endZ],
  ] as readonly Cell[],
});

/** @param trial - Singleton historical challenge or wider existential outlets.
 * @returns One survey and both signed half-open districts. An allowed outlet
 * is not a road. Neither stock, direction, branch nor ramp is prescribed. */
export function twinSketch(trial: TwinTrial): SiteSketch {
  const samples: SiteSample[] = [];
  const wide = trial === "B" || trial === "B0";
  for (let z = 0; z < 32; z++)
    for (let x = 0; x < 32; x++) {
      const at: Cell = [x, z];
      if (x < 13 || x > 18) samples.push({ layer: "water", at, value: 0 });
      const west = x === 0 && (wide ? z >= 6 && z <= 9 : z === 7);
      const east = x === 31 && (wide ? z >= 22 && z <= 25 : z === 24);
      if ((x === 0 || x === 31 || z === 0 || z === 31) && !west && !east)
        samples.push({ layer: "road", at, value: 0 });
    }
  return {
    size: 32,
    cellSize: 8,
    relief: 1.8,
    vegetation: 0.16,
    style: { hue: 84, period: 0.64, richness: 0.48 },
    rivers: 0,
    lakes: 0,
    samples,
    zones: [
      box("channel", 13, 0, 19, 32),
      box("permit", 10, 4, 22, 28),
      box("wholesale", 1, 9, 12, 23),
      box("square", 20, 9, 31, 23),
    ],
    features: [{ id: "meridian", kind: "river", zones: ["channel"] }],
    decks: [{ id: "quay", river: "meridian", zones: ["permit"] }],
    items: [
      { id: "mart", form: "built:Retail", zones: ["wholesale"] },
      { id: "forum", form: "built:Assembly", zones: ["square"] },
    ],
    links: [{ from: "mart", to: "forum", kind: "connect", distance: 1, via: "quay" }],
    frontages: [
      {
        id: "kilns",
        type: "built:Housing",
        min: [-24, -42],
        end: [-2, 16],
        count: [7, 8],
        floors: [1, 2],
      },
      {
        id: "arcades",
        type: "built:Retail",
        min: [34, 16],
        end: [56, 74],
        count: [7, 8],
        floors: [1, 2],
      },
    ],
  };
}

/** @param catalog - Exact host installation (legacy for refusal controls).
 * @param trial - The preregistered cases, never adapted to planner output.
 * @returns Typed draft only. Admission, hashing, delivery and replay are not
 * performed here. Old installations must not silently drop the new predicates. */
export function twinCut(catalog: string, trial: TwinTrial) {
  const head = {
    world: parseDurableId("town:twin-cut", ""),
    timeline: parseDurableId("branch:quays", ""),
    seed: parseWorldSeed(68301427),
    catalog,
    writerEpoch: 1,
    revision: 0,
    nextSequence: 1,
  };
  const sketch = twinSketch(trial);
  const original = siteDraft(head, sketch);
  const extra =
    trial === "A0" || trial === "B0"
      ? []
      : [
          author.require("supply.west", "precinct:serveAll", "kilns", author.ref("forum"), "quay"),
          author.require("supply.east", "precinct:serveAll", "arcades", author.ref("mart"), "quay"),
        ];
  return { head, sketch, draft: { ...original, constraints: [...original.constraints, ...extra] } };
}
