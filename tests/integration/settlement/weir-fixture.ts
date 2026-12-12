import { parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import type { Cell, SiteSample, SiteSketch } from "@scenurgy/settlement-pack";
import { siteBuildings } from "@scenurgy/buildings-pack/site";
import {
  avenueSitePack,
  connectorSitePack,
  districtSitePack,
  feederSitePack,
  reachSitePack,
  regionalSitePack,
  siteDraft,
} from "@scenurgy/settlement-pack/specialists";

/** Existing production providers only. No new vocabulary, no projected
 * role, itinerary, supplier or guaranteed door is smuggled into the World. */
export const weirStock = [
  districtSitePack,
  reachSitePack,
  regionalSitePack,
  feederSitePack,
  avenueSitePack,
  connectorSitePack,
  siteBuildings,
];

const patch = (id: string, x: number, z: number, endX: number, endZ: number) => ({
  id,
  vertices: [
    [x, z],
    [endX, z],
    [endX, endZ],
    [x, endZ],
  ] as readonly Cell[],
});

/** @param catalog - The exact installed old suppliers on the receiving host.
 * @returns A distinct small-capacity reference for station readback only.
 * Not a Twin Cut variant. The homes and shops have room to face the two
 * public continuations without an extra exterior street. */
export function oldWeir(catalog: string) {
  const head = {
    world: parseDurableId("town:old-weir", ""),
    timeline: parseDurableId("branch:reed", ""),
    writerEpoch: 1,
    nextSequence: 1,
    revision: 0,
    seed: parseWorldSeed(40581763),
    catalog,
  };
  const samples: SiteSample[] = [];
  for (let z = 0; z < 26; z++)
    for (let x = 0; x < 26; x++) {
      const at: Cell = [x, z];
      if (z < 11 || z > 14) samples.push({ layer: "water", at, value: 0 });
      const north = z === 0 && x >= 3 && x <= 11;
      const south = z === 25 && x >= 14 && x <= 22;
      if ((x === 0 || x === 25 || z === 0 || z === 25) && !north && !south)
        samples.push({ layer: "road", at, value: 0 });
    }
  const sketch: SiteSketch = {
    size: 26,
    cellSize: 8.25,
    relief: 0.94,
    vegetation: 0.27,
    style: { hue: 139, period: 0.68, richness: 0.34 },
    lakes: 0,
    rivers: 0,
    samples,
    zones: [
      patch("cut", 0, 11, 26, 15),
      patch("strip", 3, 8, 23, 18),
      patch("lower", 5, 16, 25, 25),
      patch("upper", 1, 1, 21, 10),
    ],
    features: [{ id: "sluice", kind: "river", zones: ["cut"] }],
    decks: [{ id: "cobbles", river: "sluice", zones: ["strip"] }],
    items: [
      { id: "arcade", form: "built:Retail", zones: ["upper"] },
      { id: "plaza", form: "built:Assembly", zones: ["lower"] },
    ],
    links: [{ kind: "connect", from: "plaza", to: "arcade", via: "cobbles", distance: 1 }],
    frontages: [
      {
        id: "grove",
        type: "built:Housing",
        min: [-3, -26],
        end: [27, -2],
        count: [1, 2],
        floors: [1, 1],
      },
      {
        id: "docks",
        type: "built:Retail",
        min: [-1, 28],
        end: [29, 52],
        count: [1, 2],
        floors: [1, 2],
      },
    ],
  };
  return { head, sketch, draft: siteDraft(head, sketch) };
}

/** Narrow geometric questions, never part of the old grant. Listed in
 * noncanonical order; reversing them must not change the measured membership. */
export const inquiries = [
  { zone: "grove", target: "plaza", deck: "cobbles" },
  { zone: "docks", target: "arcade", deck: "cobbles" },
] as const;
