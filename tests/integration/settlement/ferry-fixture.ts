import { parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import type { Cell, SiteSample, SiteSketch } from "@scenurgy/settlement-pack";
import { siteDraft } from "@scenurgy/settlement-pack/specialists";

/** Old published implementation identities, not permission for any new streets. */
export const ferryEdition = "b14be9b6110cd433040f144584d45a2ac77ca269db74631123c1f2c3aabbb314";

const box = (id: string, x: number, z: number, u: number, v: number) => ({
  id,
  vertices: [
    [x, z],
    [u, z],
    [u, v],
    [x, v],
  ] as readonly Cell[],
});

/** @returns One immutable experiment specification frozen at 54b3f776.
 * All three recipients share one World. The two west zones have a two-column
 * no-construction interval between them, not an authored road. Neither the
 * terminal sites nor the bank crossing are fixed by positive paint or pins. */
export function longFerry() {
  const head = {
    world: parseDurableId("town:long-ferry", ""),
    timeline: parseDurableId("branch:hearth", ""),
    writerEpoch: 1,
    revision: 0,
    nextSequence: 1,
    seed: parseWorldSeed(81793051),
    catalog: ferryEdition,
  };
  const samples: SiteSample[] = [];
  for (let z = 0; z < 36; z++)
    for (let x = 0; x < 36; x++) {
      const at: Cell = [x, z];
      if (x < 16 || x > 19) samples.push({ layer: "water", at, value: 0 });
      const west = x === 0 && z >= 7 && z <= 14;
      const east = x === 35 && z >= 20 && z <= 28;
      if ((x === 0 || x === 35 || z === 0 || z === 35) && !west && !east)
        samples.push({ layer: "road", at, value: 0 });
    }

  const sketch: SiteSketch = {
    size: 36,
    cellSize: 9.25,
    relief: 0.78,
    vegetation: 0.19,
    style: { hue: 211, period: 0.53, richness: 0.41 },
    rivers: 0,
    lakes: 0,
    samples,
    zones: [
      box("channel", 16, 0, 20, 36),
      box("deck", 12, 6, 24, 30),
      box("mill", 1, 6, 14, 26),
      box("hall", 22, 8, 35, 31),
    ],
    features: [{ id: "rush", kind: "river", zones: ["channel"] }],
    decks: [{ id: "ferry", river: "rush", zones: ["deck"] }],
    items: [
      { id: "forge", form: "built:Production", zones: ["mill"] },
      { id: "court", form: "built:Assembly", zones: ["hall"] },
    ],
    links: [{ kind: "connect", from: "forge", to: "court", distance: 1, via: "ferry" }],
    frontages: [
      {
        id: "terrace",
        type: "built:Housing",
        min: [-38, 0],
        end: [-2, 27],
        count: [2, 3],
        floors: [1, 2],
      },
      {
        id: "loft",
        type: "built:MultiFamily",
        min: [-80, 1],
        end: [-40, 20],
        count: [2, 3],
        floors: [2, 3],
      },
      {
        id: "bond",
        type: "built:Warehouse",
        min: [38, 8],
        end: [74, 36],
        count: [2, 3],
        floors: [1, 2],
      },
    ],
  };
  return { head, sketch, draft: siteDraft(head, sketch) };
}
