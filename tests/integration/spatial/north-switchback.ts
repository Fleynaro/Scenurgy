import type { Cell, SiteSample, SiteSketch } from "@scenurgy/settlement-pack";
import { parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import { districtCaveCatalog } from "../../../apps/client/composition/site-installation";

/** Frozen before the first worker request. These IDs, paint loops, polygon
 * corners, palette and plant density concretize the held North brief. No
 * supplier choice, facing, branch position, signed lot or fallback is supplied. */
export const northRoot = {
  world: parseDurableId("town:north-switchback", ""),
  timeline: parseDurableId("branch:ridge", ""),
  seed: parseWorldSeed(91372061),
  catalog: districtCaveCatalog,
  writerEpoch: 1,
  revision: 0,
  nextSequence: 1,
};

const size = 31;
const zone = (id: string, x0: number, z0: number, x1: number, z1: number) => ({
  id,
  vertices: [
    [x0, z0],
    [x1, z0],
    [x1, z1],
    [x0, z1],
  ] as readonly Cell[],
});

/** @param edition - The original river-keyed via (not installed in
 * districtCaveCatalog) or the admitted separate, named deck authority.
 * @returns Identical survey geometry, roles and route demand. The named
 * form transfers the one crossing obligation, never adds a second bridge
 * or a convenient narrow reach around the only permitted wet station. */
export function northSketch(edition: "literal" | "named"): SiteSketch {
  const samples: SiteSample[] = [];
  for (let z = 0; z < size; z++)
    for (let x = 0; x < size; x++) {
      const at: Cell = [x, z];
      // Four dry borders except two opposite outlets. The two banks keep
      // a single transverse gate on the stipulated straight watercourse.
      if (x === 0 || x === 30 || x === 15 || x === 17 || (x !== 16 && (z === 0 || z === 30)))
        samples.push({ at, layer: "water", value: 0 });
      const deniedAtLight = (x === 8 && (z === 6 || z === 8)) || (x === 9 && z === 7);
      if (deniedAtLight || (z === 0 && x !== 7) || (x === 16 && z !== 17))
        samples.push({ at, layer: "road", value: 0 });
    }
  const river = { id: "rill", kind: "river" as const, zones: ["valley"] };
  return {
    size,
    cellSize: 4.625,
    relief: 1.35,
    vegetation: 0.23,
    style: { hue: 103, richness: 0.57, period: 0.44 },
    lakes: 0,
    rivers: 0,
    samples,
    zones: [
      zone("valley", 12, 0, 21, 31),
      zone("market", 1, 9, 14, 28),
      zone("hill", 19, 2, 31, 29),
      zone("cut", 21, 6, 30, 25),
    ],
    courses: [
      {
        id: "spur",
        layer: "road",
        vertices: [
          [7, 0],
          [7, 7],
        ],
      },
    ],
    ...(edition === "literal"
      ? { features: [{ ...river, crossing: true as const }] }
      : {
          features: [river],
          decks: [{ id: "arch", river: river.id, zones: ["valley"] }],
        }),
    items: [
      { id: "lamp", form: "light", pin: [8, 7] },
      { id: "mart", form: "built:Retail", zones: ["market"] },
      { id: "deep", form: "hollow:Subterranean", zones: ["hill", "cut"] },
    ],
    links: [
      { from: "lamp", to: "mart", kind: "connect", distance: 1 },
      {
        from: "mart",
        to: "deep",
        kind: "connect",
        distance: 1,
        via: edition === "literal" ? river.id : "arch",
      },
    ],
    frontages: [
      {
        id: "switch",
        type: "built:Housing",
        min: [-42, -24],
        end: [16, -2],
        count: [7, 8],
        floors: [1, 1],
      },
    ],
  };
}
