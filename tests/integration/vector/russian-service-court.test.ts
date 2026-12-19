import { LIMITS, openVectorGeneration, validateMap, type Instance, type Page, type VectorMap, type XZ } from "@scenurgy/generation-pack";
import { decodeGarage, garagePlan } from "@scenurgy/russia-pack/urban/parameters";
import { expect, it } from "vitest";
import { corners, offset, relative } from "../../../asset-packs/generation/urban/metric";
import { createFeature } from "../../../apps/client/generation/vectors";
import { russiaWorldExamples } from "../../../apps/client/generation/russia-world-examples";
import { packetBytes, readPacket } from "../../../apps/client/generation/packet";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
import { obstacles } from "../../../apps/client/games/drive/obstacles";

const owner = { x: 0, z: 1 };
const sites = [
  { seed: 176, doors: 8, x: 105.939, z: 180.961, yaw: -1.583, old: 1372.05, bytes: 8212228 },
  { seed: 101, doors: 6, x: 88.381, z: 191.839, yaw: 0.518, old: 876.882, bytes: 9080698 },
] as const;

function town(seed: number) {
  const sample = russiaWorldExamples.find(p => p.map.seed === seed);
  if (!sample) throw Error("Missing stock map");
  return openVectorGeneration(sample.map);
}

async function load(world: ReturnType<typeof town>, page: Page, lod: 0 | 1 | 2) {
  const result = await world.page({ page, lod });
  expect(result.issues).toEqual([]);
  const stamp = { page, lod, epoch: 1, revision: 1 };
  const bytes = packetBytes(readPacket({ stamp, result, elapsedMs: 0 }, stamp));
  expect(bytes).toBeLessThanOrEqual(LIMITS.pageBytes);
  const rows = result.instances;
  expect(new Set(rows.map(i => i.id)).size).toBe(rows.length);
  return { rows, bytes };
}

/** Measure the real emitted top and require exactly two opposing uses of
 * every edge. A full-width slab below the drive would fail the area budget. */
function footprint(slab: Instance) {
  const rims = new Map<string, number>();
  let area = 0;
  for (const { indices, positions: p } of slab.meshes) {
    for (let i = 0; i < indices.length; i += 3) {
      const a = Number(indices[i]) * 3, b = Number(indices[i + 1]) * 3, c = Number(indices[i + 2]) * 3;
      for (const [l, h] of [[a, b], [b, c], [c, a]] as const) {
        const key = JSON.stringify([...p.slice(l, l + 3), ...p.slice(h, h + 3)]);
        rims.set(key, (rims.get(key) ?? 0) + 1);
      }
      const dx = Number(p[b]) - Number(p[a]), dz = Number(p[b + 2]) - Number(p[a + 2]);
      const ux = Number(p[c]) - Number(p[a]), uz = Number(p[c + 2]) - Number(p[a + 2]);
      area += Math.max(0, dz * ux - dx * uz) * 0.5;
    }
  }
  for (const [key, count] of rims) {
    const v = JSON.parse(key) as number[];
    expect(count).toBe(1);
    expect(rims.get(JSON.stringify([...v.slice(3), ...v.slice(0, 3)]))).toBe(1);
  }
  return area;
}

/** These two original auto lots had five outward doors next to traffic.
 * The same resolved address must remain usable instead of clearing a
 * hole or restoring a street-facing row as an unsigned fallback. */
function expectBackfill(rows: readonly Instance[], id: string) {
  expect(rows.some(i => i.id === id && i.classId === "garage-row"), id).toBe(false);
  const garden = rows.filter(i => i.id.startsWith(id + ":garden:"));
  expect(garden.some(i => i.classId === "public-paving"), id).toBe(true);
  expect(garden.some(i => i.classId === "bench"), id).toBe(true);
  expect(garden.some(i => i.classId === "shrub" || i.classId === "tree"), id).toBe(true);
}

const formerlyOutwardConcrete = '["streets","~auto:0:0:region","parcel",-2,2,"s",1]';
const formerlyOutwardBrick = '["streets","~auto:0:0:region","parcel",1,1,"w",0]';

/** @param rows - Actual generated road stock. @param mouth - Original
 * public curb contact. @param yaw - Signed garage approach direction.
 * @returns Real lowered kerb vertices surrounding that same opening. */
function garageRampAt(rows: readonly Instance[], mouth: XZ, yaw: number) {
  const ramp: { x: number; z: number; y: number }[] = [];
  for (const road of rows.filter(i => i.classId === "road")) for (const m of road.meshes) {
    for (const p of m.surfaces ?? []) if (p.part.includes("drive-ramp")) {
      for (let j = p.firstIndex; j < p.firstIndex + p.indexCount; j++) {
        const k = 3 * Number(m.indices[j]);
        const knot = offset(road.at, road.yaw, Number(m.positions[k]), Number(m.positions[k + 2]));
        const q = relative(mouth, yaw, knot);
        if (Math.abs(q.z) < 2.2 && Math.abs(q.x) < 2)
          ramp.push({ ...q, y: road.at.y + Number(m.positions[k + 1]) });
      }
    }
  }
  return ramp;
}

for (const site of sites) it("connects opposed banks to a level crossing in town " + site.seed, async () => {
  const world = town(site.seed);
  let plan = "";
  for (const lod of [1, 0, 2] as const) {
    const { rows, bytes } = await load(world, owner, lod);
    const beds = rows.filter(i => i.params?.layout === "garage-court");
    console.log("GarageCourt", site.seed, lod, bytes,
      rows.filter(i => i.classId === "garage-row").map(i => i.id).join(" "));
    expect(beds).toHaveLength(1);
    const slab = beds[0];
    if (!slab?.params) throw Error("Missing garage court");
    const root = slab.id.slice(0, -":paving".length);
    const rowsInCourt = rows.filter(i => i.classId === "garage-row" && i.id.startsWith(root));
    expect(rowsInCourt).toHaveLength(2);
    expect(rows.some(i => i.id === root)).toBe(false);
    const layout = JSON.stringify([slab.params, ...rowsInCourt.map(i => [i.id, i.yaw, i.at, i.params])]);
    if (plan) expect(layout).toBe(plan);
    plan = layout;
    const { yaw } = slab;
    const end = Number(slab.params.depth) / 2, apron = Number(slab.params.apron);
    const width = Number(slab.params.width), aisle = Number(slab.params.aisle);
    const table = end - apron, rear = -(Number(slab.params.padDepth) + apron) / 2;
    const centre = offset(slab.at, yaw, 0, -apron / 2);
    expect(centre.x).toBeCloseTo(site.x, 2);
    expect(centre.z).toBeCloseTo(site.z, 2);
    expect(yaw).toBeCloseTo(site.yaw, 2);
    const area = footprint(slab);
    expect(area).toBeLessThan(site.old * 0.60);
    if (lod === 1) expect(bytes).toBeLessThan(site.bytes * 1.05);
    const grid = new SurfaceGrid({ min: { x: -128, z: 0 }, max: { x: 256, z: 384 } });
    for (const m of slab.meshes) Array.from(grid.add(slab, m));
    expect(grid.lanes).toEqual([]);
    const sample = (x: number, z: number) => {
      const p = offset(slab.at, yaw, x, z);
      return grid.sample(p.x, p.z);
    };
    expect(sample(-4, table - 0.7)).toBeUndefined();
    expect(sample(4, table - 0.7)).toBeUndefined();
    // The existing footway and new internal through-walk are separate.
    // Inspect the actual road triangles, not the requested interval alone.
    const mouth = offset(slab.at, yaw, 0, end);
    for (const road of rows.filter(i => i.classId === "road"))
      for (const m of road.meshes) Array.from(grid.add(road, m));
    const ramp = garageRampAt(rows, mouth, yaw);
    for (const side of [-1, 1]) {
      const cheek = ramp.filter(v => Math.abs(v.x - side * 1.9) < 0.0001);
      expect(cheek.some(v => Math.abs(v.z) < 0.0001 && Math.abs(v.y - 5.23) < 0.0001)).toBe(true);
      expect(cheek.some(v => Math.abs(v.z - 1.4) < 0.0001 && Math.abs(v.y - 5.08) < 0.0001)).toBe(true);
    }
    for (let x = -width / 2 + 0.02; x < width / 2; x += 0.17) for (const t of [0.01, 0.95, 1.89]) {
      expect(sample(x, table + t)?.kind).toBe("walk");
      expect(sample(x, table + t)?.y).toBeCloseTo(5.23, 4);
    }
    expect(sample(0, table - 0.01)?.kind).toBe("road");
    expect(sample(0, table + 1.91)?.kind).toBe("road");
    // Test actual Drive OBBs across the corridor, including utility posts.
    const cache = new WeakMap();
    const blocks = rows.flatMap(i => Array.from(obstacles(i, cache)))
      .filter(b => !!b && b.yMin < 7.5 && b.yMax > 5.23);
    for (const x of [-1.86, 0, 1.86]) for (let z = end + 2; z > rear + 0.1; z -= 0.125) {
      const descent = Math.min(1, Math.max(0, (z - end) / 1.4));
      expect(sample(x, z)?.y).toBeCloseTo(5.23 - 0.15 * descent, 4);
      const p = offset(slab.at, yaw, x, z);
      for (const b of blocks) {
        if (!b || Math.abs(p.x - b.x) + Math.abs(p.z - b.z) > 2 * (b.halfWidth + b.halfLength)) continue;
        const q = relative(b, b.yaw, p);
        if (Math.abs(q.x) < b.halfWidth && Math.abs(q.z) < b.halfLength)
          throw Error("Blocked service lane: " + b.id);
      }
    }
    const numbers = new Set<number>();
    let remaining = Infinity, entries = 0;
    for (const bank of rowsInCourt) {
      const stock = decodeGarage(bank.params), row = garagePlan(stock);
      expect(stock.bays).toBe(site.doors / 2);
      expect(stock.shell).toBe("steel");
      expect(bank.at.y).toBeCloseTo(5.23, 4);
      const face = relative(centre, yaw, offset(bank.at, bank.yaw, 0, stock.depth / 2));
      expect(Math.abs(face.x)).toBeCloseTo(aisle / 2, 4);
      expect(Math.abs(face.z)).toBeLessThan(0.0001);
      expect(Math.abs(Math.cos(bank.yaw - yaw))).toBeLessThan(0.0001);
      const floor = Math.min(...bank.meshes.map(m => {
        let low = Infinity;
        for (let j = 1; j < m.positions.length; j += 3) low = Math.min(low, Number(m.positions[j]));
        return low;
      }));
      expect(floor + bank.at.y).toBeCloseTo(5.23, 4);
      for (const [index, entry] of row.entries.entries()) {
        numbers.add(stock.number + index);
        entries++;
        for (const hand of [-1, 1]) {
          const half = entry.width / 2;
          const axis = offset(bank.at, bank.yaw, entry.x + hand * half, entry.z + 0.034);
          for (let step = 0; step <= 12; step++) {
            const angle = hand * step / 12 * stock.pull * Math.PI / 2;
            const tip = offset(axis, bank.yaw + angle, -hand * (half - 0.0065), 0);
            const q = relative(slab.at, yaw, tip);
            remaining = Math.min(remaining, Math.abs(q.x) * 2);
            expect(sample(q.x, q.z)?.y).toBeCloseTo(5.23, 4);
          }
        }
        for (let z = 0; z <= 5.5; z += 0.125) for (const x of [-1.3, 0, 1.3]) {
          const q = relative(slab.at, yaw, offset(bank.at, bank.yaw, entry.x + x, entry.z + z));
          expect(sample(q.x, q.z)?.y).toBeCloseTo(5.23, 4);
          expect(Math.abs(q.x)).toBeLessThan(aisle / 2 + 0.0001);
        }
      }
    }
    expect(remaining).toBeGreaterThan(4.5);
    expect(numbers.size).toBe(site.doors);
    expect(entries).toBe(site.doors);
    console.log("GarageCourt", site.seed, lod, { area, entries, aisle, remaining, bytes });
    if (site.seed === 101) expectBackfill(rows, formerlyOutwardConcrete);
  }
}, 25_000);

it("backfills the second outward row and retains genuine cottage garages", async () => {
  const main = await load(town(101), { x: 1, z: 0 }, 1);
  expectBackfill(main.rows, formerlyOutwardBrick);
  // Do not waive the existing measured owner packet ceiling.
  expect(main.bytes).toBeLessThan(8_600_000);
  const session = town(138);
  let garages = 0;
  for (const [x, z, expected] of [[1, 1, 6307686], [1, 0, 7247172], [0, 0, 9543870], [0, 1, 7257838]] as const) {
    const p = await load(session, { x, z }, 1);
    expect(p.bytes).toBe(expected);
    for (const i of p.rows.filter(t => t.classId === "garage-row")) {
      expect(i.id.endsWith(":garage")).toBe(true);
      expect(i.params?.bays).toBe(1);
      garages++;
    }
  }
  expect(garages).toBe(2);
}, 20_000);

it.each(sites)("vetoes residential garage stock and its exact kerb cut on reserved work land: $seed", async (site) => {
  const map = russiaWorldExamples.find((item) => item.map.seed === site.seed)?.map;
  if (!map) throw Error("Missing signed cooperative fixture");
  const before = (await load(openVectorGeneration(map), owner, 1)).rows;
  const slab = before.find((i) => i.params?.layout === "garage-court");
  if (!slab?.params) throw Error("Expected a real two-bank garage court");
  const parent = slab.id.slice(0, -":paving".length);
  const bank = before.find((i) => i.id === parent + ":left-bank");
  if (!bank) throw Error("Missing existing residential bank");
  const end = Number(slab.params.depth) / 2, apron = Number(slab.params.apron);
  const mouth = offset(slab.at, slab.yaw, 0, end);
  const approach = offset(slab.at, slab.yaw, 0, end - apron - 0.6);
  const sideBed = offset(slab.at, slab.yaw, Number(slab.params.padWidth) / 2 + 0.24, -apron / 2);
  const parents = (items: readonly Instance[]) => items.filter((i) =>
    i.id.startsWith(parent + ":") && (i.classId === "garage-row" || i.params?.layout === "garage-court"));
  const streets = (items: readonly Instance[]) => items.filter((i) => i.classId === "road" || i.classId === "junction")
    .map(({ id, at, yaw }) => [id, at, yaw]);
  expect(garageRampAt(before, mouth, slab.yaw).length).toBeGreaterThan(0);
  expect(parents(before)).toHaveLength(3);

  /** A real board context edit is a local reservation, not a new city. */
  const edited = (at: XZ, landUse: "industrial" | "service", width: number, depth: number): VectorMap => {
    const feature = createFeature(map, "area", "context", corners(at, slab.yaw, width, depth), 0);
    if (feature?.kind !== "area") throw Error("Editor context tool unavailable");
    const checked = validateMap(JSON.parse(JSON.stringify({
      ...map, features: [...map.features, { ...feature, priority: 17, context: { landUse, industry: 0 } }],
    })));
    expect(checked.issues).toEqual([]);
    if (!checked.map) throw Error("Missing valid Editor work overlay");
    return checked.map;
  };
  for (const [at, use] of [[bank.at, "industrial"], [approach, "service"]] as const) {
    const after = (await load(openVectorGeneration(edited(at, use, 2.4, 2.4)), owner, 1)).rows;
    expect(parents(after)).toEqual([]);
    expect(streets(after)).toEqual(streets(before));
    expect(garageRampAt(after, mouth, slab.yaw)).toEqual([]);
  }
  // The neighbouring plantable sliver is inside the old bounding rectangle
  // but outside the footprint and the signed motor approach.
  const adjacent = (await load(openVectorGeneration(edited(sideBed, "industrial", 0.16, 0.5)), owner, 1)).rows;
  expect(parents(adjacent)).toEqual(parents(before));
  expect(garageRampAt(adjacent, mouth, slab.yaw)).toEqual(garageRampAt(before, mouth, slab.yaw));
}, 40_000);
