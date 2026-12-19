import type { Values } from "../contracts";
import { dice } from "../core";
import type { Parcel } from "./frontage";
import { offset } from "./metric";
import type { Slot } from "./pockets";
import { bankFurnish } from "./promenade-bank-stock";
import { promenadeProfile } from "./promenade-paving";

/** @param bright - Upright silver birch or fuller linden. @param radius - Nominal
 * crown radius, metres. The nursery still measures all native LODs before fit. */
function crown(bright: boolean, radius: number): Values {
  return {
    height: bright ? 9.2 : 7.8, radius, depth: bright ? 0.78 : 0.92,
    crownBase: bright ? 0.36 : 0.32, peak: bright ? 0.59 : 0.5,
    leader: bright ? 0.92 : 0.5, upper: bright ? 0.74 : 0.53,
    trunkRadius: bright ? 0.16 : 0.21, tiers: bright ? 8 : 7,
    barkBands: bright ? 0.72 : 0.08, pendant: bright ? 0.3 : 0.15,
    bark: bright ? 0xb8b7a5 : 0x6b6558, foliage: bright ? 0x748941 : 0x57733b,
    needle: 0, pinnate: 0, rootCount: 0, rootExposure: 0, lean: 0, windsweep: 0,
    whorl: 4, forks: 2, branchDensity: 1, leafDensity: 1, irregularity: 0.22, cluster: 1.15,
    leafSize: 1.65, leafWidth: 0.96, leafPoint: 0.19, lower: 0.18, lift: 0.39, bend: 0.14,
    breakage: 0, infection: 0, droop: 0.15, forkSpread: 0.42,
  };
}

/** @param lot - Outside verge oriented with +Z towards a real sidewalk.
 * @param seed - World revision. @param sidewalk - Exact sidewalk finished level.
 * @returns One connected public width and a row of crowns. Reserve a clear
 * path across the whole length. Independent intervals share a kerb and a
 * station phase, never a page-local first or last tree. */
export function promenadeStock(lot: Parcel, seed: number, sidewalk: number): Slot[] {
  const { width, depth, id, corridor, block, station } = lot;
  if (!lot.promenade) return [];
  // A bank path has no 23 cm sidewalk to meet. Fit the wooded side and
  // seating to a low footway with an accessible lip against dry terrain.
  const rise = lot.roadWidth === 0 ? 0.04 : sidewalk;
  const { start, end, gateStart, gateEnd } = lot.promenade;
  const caps = lot.roadWidth === 0 ? { capStart: start && !gateStart, capEnd: end && !gateEnd } : {};
  const row = (key: string) => dice(seed, corridor + ":" + String(block) + ":" + key);
  const pick = (key: string) => dice(seed, id + ":" + key);
  const detail = lot.context.urbanDetail ?? 1;
  const rest = ((caps.capStart || caps.capEnd) && detail >= 0.58) || (station + Math.floor(row("rest") * 4)) % 4 === 0 && detail >= 0.63;
  const phase = row("sweep") * 6 + station * 1.84;
  const out: Slot[] = [{
    id: id + ":width", at: lot.at, width, depth, step: 0,
    options: [{ classId: "public-paving", params: { layout: "promenade", width, depth, rise, phase, rest, start, end, ...caps } }],
  }];
  const add = (name: string, x: number, z: number, w: number, d: number, options: Slot["options"]) =>
    out.push({ id: id + ":" + name, at: offset(lot.at, lot.yaw, x, z),
      width: w, depth: d, options, step: rise, streetside: "square" });
  // The second, shaded walking lane keeps 2.05 m clear even behind a
  // utility pole. The seat is INSIDE the widened bay, facing the street.
  if (rest) add("bench", 0, lot.roadWidth === 0 ? 1.77 : 2.27, 2.62, 1.08, [{ classId: "bench", params: { places: 3 } }]);
  if (lot.roadWidth === 0) {
    const courses = promenadeProfile({width,phase,rise,rest,start,end,...caps});
    return out.concat(bankFurnish(lot, seed, courses, rise, crown));
  }
  const n = width >= 9.7 && detail >= 0.57 ? 2 : 1;
  const spacing = width / n;
  for (let j = 0; j < n; j++) {
    const label = String(j);
    const x = spacing * (j + 0.5 - n / 2) + 0.28 * (pick("stem" + label) - 0.5);
    const z = -1.42 + 0.42 * (pick("row" + label) - 0.5);
    // The street nursery plants in families; occasional replacements
    // vary the skyline. Keep shape options quantized for atlas reuse.
    const bright = (row("nursery") > 0.55) !== (pick("replacement" + label) < 0.26);
    const radius = spacing > 5.6 ? 1.8 : 1.6;
    add("tree." + label, x, z, spacing - 0.32, 5.68, [
      { classId: "tree", params: crown(bright, radius) },
      { classId: "tree", params: crown(bright, 1.5) },
      { classId: "tree", params: crown(bright, 1.3) },
      { classId: "tree", params: { ...crown(bright, 1.1), cluster: 0.96 } },
    ]);
  }
  // Groups of low privet fill the space beneath the high branches.
  // Separate stems from the flared tree bases and stop at least 30 cm
  // short of the widest seat bay. No green summer shrubs on winter soil.
  if (n === 2 && detail >= 0.64 && pick("understory") < detail &&
      (lot.context.winter ?? 0) < 0.32 && (lot.context.snow ?? 0) < 0.08) {
    const twin = pick("paired") < 0.67;
    for (const side of twin ? [-1, 1] : [0]) {
      const high = side === 1 || (!side && pick("height") > 0.52);
      const shrub = { depth: 0.61, lean: 0, flowers: 0.01, berries: 0.04,
        height: high ? 1.12 : 0.86, radius: high ? 0.69 : 0.62, leaf: 0x48632e, fresh: 0x9bad51 };
      add("privet." + String(side), side * 1.02, 0.33, 2, 1.84, [
        { classId: "shrub", params: shrub },
        { classId: "shrub", params: { ...shrub, radius: 0.52, lean: 0, forkLength: 0.31 } },
      ]);
    }
  }
  return out;
}
