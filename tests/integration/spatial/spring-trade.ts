import { siteBuildings } from "@scenurgy/buildings-pack/site";
import { parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import type { Cell, SiteSample, SiteSketch } from "@scenurgy/settlement-pack";
import {
  districtSitePack,
  foothillSitePack,
  installSiteProviders,
  reachSitePack,
  regionalSitePack,
  tributarySitePack,
  type TributaryGrant,
} from "@scenurgy/settlement-pack/specialists";
import { promenadeSitePack } from "@scenurgy/settlement-pack/specialists/course";

/** @param flip - Transposed valley and spur. The spring must rise on
 * the bank opposite the onward road in either directed river frame.
 * @returns Authored limits, not a chosen bend or a recovered recipe. */
export function springGrant(flip: boolean): TributaryGrant {
  return {
    river: "ash",
    bank: flip ? "left" : "right",
    reachM: 16,
    extentM: 78,
    springMm: 1850,
    gradePermille: 145,
    excluded: [],
  };
}

/** @param grant - Independent written permit.
 * @param reverse - Reinstall worker and cold readers without host object identity.
 * @returns Explicit linked stock. No bundled preset is assumed. */
export function tradeKit(grant: TributaryGrant, reverse = false) {
  const packs = [
    districtSitePack,
    reachSitePack,
    promenadeSitePack,
    regionalSitePack,
    foothillSitePack,
    siteBuildings,
    tributarySitePack(grant),
  ];
  return installSiteProviders(reverse ? packs.reverse() : packs);
}

/** @param flip - Project the same authored constraints along the second axis.
 * @param catalog - Exact local permit. @returns Frozen upland surveys. Only
 * the street by the light is painted; no lot, door, bridge station or
 * confluence is supplied to the planner. */
export function springTrade(flip: boolean, catalog: string) {
  const size = 35;
  const at = (x: number, z: number): Cell => (flip ? [z, x] : [x, z]);
  const zone = (id: string, x: number, z: number, u: number, v: number) => ({
    id,
    vertices: [at(x, z), at(u, z), at(u, v), at(x, v)],
  });
  const samples: SiteSample[] = [];
  for (let z = 0; z < size; z++)
    for (let x = 0; x < size; x++) {
      const wet = x >= 17 && x <= 19;
      const perimeter = x === 0 || z === 0 || x === size - 1 || z === size - 1;
      if ((perimeter && !wet) || x === 16 || x === 20)
        samples.push({ at: at(x, z), layer: "water", value: 0 });
      const blocked = (x === 27 && (z === 6 || z === 8)) || (x === 28 && z === 7);
      if (blocked || (z === 0 && x !== 26) || (wet && (z < 9 || z > 14)))
        samples.push({ at: at(x, z), layer: "road", value: 0 });
    }
  const sketch: SiteSketch = {
    size,
    cellSize: flip ? 4.125 : 3.5,
    relief: 2.7,
    vegetation: 0.21,
    style: { period: 0.51, hue: 134, richness: 0.6 },
    rivers: 0,
    lakes: 0,
    samples,
    zones: [
      zone("valley", 14, 0, 23, 35),
      zone("gate", 15, 9, 22, 15),
      zone("west", 3, 3, 13, 20),
      zone("east", 23, 11, 33, 23),
    ],
    courses: [{ id: "haul", layer: "road", vertices: [at(26, 0), at(26, 7)] }],
    features: [{ id: "ash", kind: "river", zones: ["valley"] }],
    decks: [{ id: "heron", river: "ash", zones: ["gate"] }],
    items: [
      { id: "lodge", form: "built:Housing", floors: 1, zones: ["west"] },
      { id: "market", form: "built:Retail", zones: ["east"] },
      { id: "lamp", form: "light", pin: at(27, 7) },
    ],
    links: [
      { kind: "connect", from: "lodge", to: "market", distance: 1, via: "heron" },
      { kind: "connect", from: "market", to: "lamp", distance: 1 },
    ],
  };
  const root = {
    world: parseDurableId("trade:heron", ""),
    timeline: parseDurableId("branch:upland", ""),
    catalog,
    writerEpoch: 1,
    revision: 0,
    nextSequence: 1,
    seed: parseWorldSeed(flip ? 36280411 : 72409031),
  };
  return { at, sketch, root };
}
