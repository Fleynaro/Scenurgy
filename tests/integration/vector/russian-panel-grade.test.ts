import {
  openVectorGeneration, LIMITS, owner, type Instance, type Page, type XZ, type Lod, type VectorMap,
} from "@scenurgy/generation-pack";
import { surfaceFor } from "@scenurgy/generation-pack/terrain";
import { panelDoors } from "@scenurgy/generation-pack/providers";
import { packetBytes, readPacket } from "../../../apps/client/generation/packet";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
import { expect, it } from "vitest";
// eslint-disable-next-line no-restricted-imports -- Unit check of actual foundation rejection.
import { surveyBench } from "../../../asset-packs/generation/urban/terrace";

const loop = (a: number, b: number, c: number, d: number) =>
  [{ x: a, z: b }, { x: c, z: b }, { x: c, z: d }, { x: a, z: d }];

/** A dense residential overlay above a hand-drawn Russian foothill town;
 * no artificial terrain sampler or per-address provider overrides. */
function hillside(seed: number, relief = 1, width = 15): VectorMap {
  return {
    seed, version: 1, mode: "exterior",
    context: { region: "russia", era: "modern", urbanDetail: 0.85, warmth: 0.46,
      cost: 0.39, density: 0.42, urbanRelief: relief },
    features: [
      { id: "Kama", kind: "area", role: "city", points: loop(-322, -317, 337, 345) },
      { id: "Hill-district", kind: "area", role: "context", points: loop(-272, -275, 291, 294),
        context: { density: 0.73, centrality: 0.44 } },
      { id: "North-road", kind: "line", role: "road", width,
        points: [{ x: -317, z: 41 }, { x: 312, z: 41 }] },
    ],
  };
}

function world(i: Instance, x: number, z: number) {
  const c = Math.cos(i.yaw), s = Math.sin(i.yaw);
  return { x: i.at.x + c * x + s * z, z: i.at.z - s * x + c * z };
}

async function native(map: VectorMap, pages: readonly Page[], lod: Lod) {
  const gen = openVectorGeneration(map), rows = new Map<string, Instance>();
  for (const page of pages) {
    const result = await gen.page({ page, lod });
    expect(result.issues).toEqual([]);
    const stamp = { page, lod, revision: 1, epoch: 1 } as const;
    const bytes = packetBytes(readPacket({ result, stamp, elapsedMs: 0 }, stamp));
    expect(bytes).toBeLessThanOrEqual(LIMITS.pageBytes);
    for (const item of result.instances) {
      if (item.id.endsWith(":terrace")) {
        expect(owner(item.at)).toEqual(page);
        expect(rows.has(item.id)).toBe(false);
      }
      rows.set(item.id, item);
    }
  }
  return [...rows.values()];
}

function inspect(map: VectorMap, rows: readonly Instance[], at: XZ, lod: Lod) {
  const building = rows.find((i) => i.classId === "apartment" &&
    Math.hypot(i.at.x - at.x, i.at.z - at.z) < 0.2);
  if (!building?.params) throw Error("Missing surveyed panel");
  const pad = rows.find((i) => i.id === building.id + ":terrace");
  if (!pad?.params) throw Error("No terrain-bearing court");
  const b = building.params, p = pad.params;
  const half = Number(b.sections) * (2 * Number(b.bays) * Number(b.bayWidth) + Number(b.coreWidth)) / 2;
  const rear = Number(b.depth) / 2;
  const street = (Number(p.depth) + Number(p.apron)) / 2;
  const top = Number(p.depth) / 2 - Number(p.apron) / 2 - Number(p.garden);
  const land = surfaceFor(map);
  const measure = (x: number, a: number, z: number) => {
    const hit = land.bearing([world(building, -x, a), world(building, x, a),
      world(building, x, z), world(building, -x, z)]);
    if (!hit) throw Error("No real ground under the footprint");
    return hit;
  };
  const foundation = measure(half, -rear, rear);
  const shelf = measure(Number(p.width) / 2, -Number(p.depth) / 2 + Number(p.apron) / 2, top);
  const bearing = shelf.max - shelf.min;
  const edge = measure(Number(p.width) / 2, top, street);
  expect(building.at.y - foundation.max).toBeGreaterThan(0.07);
  const skirt = pad.meshes.find((m) => m.part.startsWith("pad"));
  if (!skirt) throw Error("Missing closed retaining course");
  const heights = Array.from(skirt.positions).filter((_, i) => i % 3 === 1);
  expect(pad.at.y + Math.min(...heights)).toBeLessThan(foundation.min - 0.14);
  expect(pad.at.y + Math.max(...heights)).toBeCloseTo(building.at.y, 5);

  const min = { x: 8 * Math.floor(at.x / 8) - 32, z: 8 * Math.floor(at.z / 8) - 32 };
  const bounds = { min, max: { x: min.x + 72, z: min.z + 72 } };
  const grid = new SurfaceGrid(bounds);
  for (const item of rows)
    if (item === pad || item.classId === "road" || item.classId === "junction")
      for (const m of item.meshes)
        if (m.material !== "garden-soil" && m.material !== "paving-edge") Array.from(grid.add(item, m));
  // A successful centreline check at both stairs is insufficient: a wide
  // corner paver can still project into a skew junction beside the stairs.
  // Inspect the *rendered* front face and require walking support on both
  // sides of the entire join, not just at its midpoint or near the steps.
  const lip: number[] = [];
  for (const m of pad.meshes) {
    for (let k = 0; k < m.positions.length; k += 3) {
      if (Math.abs(Number(m.positions[k + 2]) - Number(p.depth) / 2) < 0.0001)
        lip.push(Number(m.positions[k]));
    }
  }
  const left = Math.min(...lip), right = Math.max(...lip);
  expect(left).toBeCloseTo(-Number(p.walkLeft ?? Number(p.width) / 2), 4);
  expect(right).toBeCloseTo(Number(p.walkRight ?? Number(p.width) / 2), 4);
  // Area is measured from the emitted strips. Only the surplus on
  // either side of the complete 2.4 m spurs can become planted verge.
  const publicWidth = Number(p.frontWalk);
  expect(publicWidth).toBeGreaterThanOrEqual(1.9);
  const start = Number(p.depth) / 2 - Number(p.apron) - 0.9;
  let recovered = 0;
  for (const m of pad.meshes) {
    if (m.part.startsWith("asphalt")) throw Error("Blind parallel lane");
    if (m.material !== "garden-soil") continue;
    const a: number[] = [], b: number[] = [];
    for (let j = 0; j < m.positions.length; j += 3) {
      a.push(Number(m.positions[j]));
      b.push(Number(m.positions[j + 2]));
    }
    if (Math.min(...b) >= start - 0.0001)
      recovered += (Math.max(...a) - Math.min(...a)) * (Math.max(...b) - Math.min(...b));
  }
  expect(recovered).toBeGreaterThan(1);
  const layBy = p.restSide ? 3.5 * 1.95 : 0;
  expect(pad.meshes.filter(m => m.part.startsWith("rest"))).toHaveLength(layBy ? 1 : 0);
  expect(recovered + layBy).toBeCloseTo((right - left - Number(b.sections) * 2.4) *
    (Number(p.depth) / 2 - start - publicWidth), 3);
  console.log("TerraceVerge", JSON.stringify({ id: pad.id, lod, publicWidth, recovered }));
  const runs = Math.ceil((right - left) / 0.12);
  for (let t = 0; t <= runs; t++) {
    const x = left + 0.04 + (right - left - 0.08) * t / runs;
    for (const t of [0.5, publicWidth - 0.04]) {
      const q = world(building, x, street - t);
      if (grid.sample(q.x, q.z)?.kind !== "walk") throw Error("Pinched public walk");
    }
    const a = world(building, x, street - 0.04);
    const b = world(building, x, street + 0.04);
    const inside = grid.sample(a.x, a.z), outside = grid.sample(b.x, b.z);
    if (inside?.kind !== "walk" || outside?.kind !== "walk" || Math.abs(inside.y - outside.y) >= 0.048)
      throw Error("Unserved edge: " + JSON.stringify({ lod, x, left, right, a, b, inside, outside }));
  }
  const doors = panelDoors({
    id: building.id, providerId: building.providerId, classId: "apartment", params: b, lod, seed: 1,
  });
  if (!doors?.length) throw Error("Missing stair survey");
  expect(doors.length).toBe(Number(b.sections));
  let step = 0, cover = Infinity, gradient = 0, samples = 0;
  for (const door of doors) {
    const [axis, toe] = door.approach;
    expect(toe).toBeCloseTo(top, 4);
    for (const shift of [-1.18, 1.18]) {
      for (let z = toe + 0.02; z < street; z += 0.065) {
        const q = world(building, axis + shift, z);
        if (grid.sample(q.x, q.z)?.kind !== "walk") throw Error("Pinched stair path");
      }
    }
    for (const lane of [-0.79, 0, 0.79]) {
      let previous = building.at.y;
      for (let z = toe - 0.29; z <= street + 0.58; z += 0.065) {
        const q = world(building, axis + lane, z);
        const hit = grid.sample(q.x, q.z);
        if (hit?.kind !== "walk")
          throw Error("Missing footway " + JSON.stringify({ q, axis, lane, z, street, hit, lod }));
        step = Math.max(step, Math.abs(hit.y - previous));
        cover = Math.min(cover, hit.y - land.groundAt(q));
        previous = hit.y;
        if (z > toe && z < street - Number(p.apron) - 1)
          gradient = Math.max(gradient, Math.hypot(hit.nx, hit.nz) / hit.ny);
        samples++;
      }
    }
  }
  const spread = foundation.max - foundation.min, access = edge.max - edge.min;
  console.log("RussianPanelGrade", { seed: map.seed, lod, step, cover, gradient, samples, runs, spread, bearing, access });
  expect(cover).toBeGreaterThan(0.01);
  expect(step).toBeLessThan(0.048);
  expect(gradient).toBeLessThan(0.1);
  return { spread, access, bearing, left, right, deck: building.at.y, doors: doors.length };
}

it("rejects an intervening rock ridge and an excessively short ramp before claiming a panel court", () => {
  const bank = (low: number) => ({
    groundAt: () => 5, waterAt: () => undefined, wetDistance: () => Infinity,
    bearing: () => ({ min: low, max: 5 }),
  });
  const survey = (low: number, lane: number) => surveyBench(bank(low), { x: 0, z: 0 }, 0,
    20, 32, 4.5, 10, 0.23, { landing: 6.5, lane });
  expect(survey(3.5, 15.1)).toBeUndefined();
  expect(survey(4.5, 8.1)).toBeUndefined();
  expect(survey(4.5, 15.1)).toBeDefined();
});

it("keeps both lifted stair sections level from Near to Far, joining the real hillside sidewalk", async () => {
  const map = hillside(138), at = { x: 42.38, z: -123.15 };
  for (const lod of [1, 0, 2] as const) {
    // The sidewalk corridor crosses z = -128; include its adjacent owner,
    // not a synthetic road surface inferred from the plot boundary.
    const rows = await native(map, [{ x: 0, z: -1 }, { x: 0, z: -2 }], lod);
    const route = inspect(map, rows, at, lod);
    expect(route.spread).toBeGreaterThan(0.31);
    expect(route.access).toBeGreaterThan(0.4);
    expect(route.deck).toBeCloseTo(4.83056, 4);
    expect(route.doors).toBe(2);
    expect(route.left).toBeCloseTo(-14.27149, 4);
    expect(route.right).toBeCloseTo(6.39418, 4);
  }
}, 35_000);

it("matches the single walk-up's approach on another town grain, but not a flat or American parcel", async () => {
  const map = hillside(176), at = { x: 50.67, z: 73.49 }, pages = [{ x: 0, z: 0 }];
  const rows = await native(map, pages, 1);
  const route = inspect(map, rows, at, 1);
  expect(route.spread).toBeGreaterThan(0.18);
  expect(route.access).toBeGreaterThan(0.27);
  expect(route.doors).toBe(1);
  const american: VectorMap = { ...map, context: { ...map.context, region: "american" } };
  for (const other of [hillside(176, 0), american]) {
    const control = await native(other, pages, 1);
    expect(control.some((i) => i.id.endsWith(":terrace"))).toBe(false);
    expect(control.some((i) => i.classId === "house" || i.classId === "apartment")).toBe(true);
  }
}, 32_000);

it("retains two distinct banks over a metre at the edges of an authored arterial", async () => {
  // The same city drawing, now with an 18 m through road. Its level datum
  // eases into the native hills on each side instead of raising the town.
  const map = hillside(30691, 1, 18);
  const rows = await native(map, [{ x: 0, z: -1 }, { x: 0, z: 0 }], 1);
  const north = inspect(map, rows, { x: 20.2, z: 88.02 }, 1);
  const south = inspect(map, rows, { x: 43.95, z: -24.39 }, 1);
  expect(north.bearing).toBeGreaterThan(1.09);
  expect(south.bearing).toBeGreaterThan(1.18);
  expect(Math.min(north.spread, south.spread)).toBeGreaterThan(0.6);
  expect(north.access).toBeGreaterThan(0.6);
  expect(south.deck - north.deck).toBeGreaterThan(1);
}, 32000);
