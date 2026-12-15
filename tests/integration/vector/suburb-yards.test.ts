import { surfaceFor } from "@scenurgy/generation-pack/terrain";
import { describe, expect, it } from "vitest";
import { createResolver, openVectorGeneration } from "@scenurgy/generation-pack";
import { routeProviders, relative } from "@scenurgy/generation-pack/urban";
import { LIMITS } from "@scenurgy/generation-pack/authoring";
import { readPacket, packetBytes } from "../../../apps/client/generation/packet";
import { urbanExamples } from "../../../apps/client/generation/urban-examples";

/** Recover the real paving courses from the public provider, rather than
 * repeating the generator's partition math in this test. */
function tiles(positions: Float32Array) {
  let x0 = Infinity,
    x1 = -Infinity,
    z0 = Infinity,
    z1 = -Infinity;
  for (let k = 0; k < positions.length; k += 3) {
    const x = Number(positions[k]),
      z = Number(positions[k + 2]);
    x0 = Math.min(x, x0);
    x1 = Math.max(x, x1);
    z0 = Math.min(z, z0);
    z1 = Math.max(z, z1);
  }
  return { x0, x1, z0, z1 };
}

describe("Garden streets", () => {
  it("reserves a complete pedestrian through zone and a second gap exactly at the garage", async () => {
    const resolve = createResolver(routeProviders);
    const entrances = [-7.25, 0, 7.25].flatMap((drive) => [
      { drive, isolatedWalk: false },
      { drive, isolatedWalk: true },
    ]);
    for (const { drive, isolatedWalk } of entrances) {
      const params = {
        layout: "garden-home",
        ...(isolatedWalk && { isolatedWalk: true }),
        apron: 4.5,
        rise: 0.23,
        width: 22.4,
        depth: 33,
        garden: 9.8,
        drive,
      };
      const request = {
        id: "garden",
        classId: "public-paving",
        params,
        seed: 3,
        lod: 0 as const,
      };
      const actual = await resolve(request);
      if (!actual.asset) throw Error(actual.issue.message);
      const rects = actual.asset.meshes.map((m) => ({ ...tiles(m.positions), name: m.part }));
      const area = rects.reduce((s, t) => s + (t.x1 - t.x0) * (t.z1 - t.z0), 0);
      expect(area).toBeCloseTo(params.width * params.depth, 3);
      for (const [k, t] of rects.entries()) {
        for (const b of rects.slice(0, k)) {
          const x = Math.min(t.x1, b.x1) - Math.max(t.x0, b.x0);
          const z = Math.min(t.z1, b.z1) - Math.max(t.z0, b.z0);
          expect(Math.min(x, z)).toBeLessThan(0.0001);
        }
      }
      expect(rects.filter((r) => r.name.startsWith("drive"))).toHaveLength(drive ? 2 : 0);
      for (const t of rects.filter((r) => r.name.startsWith("drive")))
        expect((t.x0 + t.x1) / 2).toBeCloseTo(drive);
      const walk = rects.find((r) => r.name.startsWith("walk"));
      if (!walk) throw Error("Missing through walk");
      if (isolatedWalk) {
        expect(walk.x0).toBeCloseTo(drive < 0 ? drive - 1.63 : -1.13);
        expect(walk.x1).toBeCloseTo(drive > 0 ? drive + 1.63 : 1.13);
      } else expect(walk.x1 - walk.x0).toBeCloseTo(params.width);
      expect(walk.z1 - walk.z0).toBeCloseTo(1.9);
      const kerbLink = rects.find(
        (r) =>
          r.name.startsWith(drive ? "drive" : "path") &&
          r.x0 < drive &&
          r.x1 > drive &&
          Math.abs(r.z1 - params.depth / 2) < 0.001,
      );
      if (!kerbLink) throw Error("No continuous link to the public sidewalk");
      expect(kerbLink.z0).toBeCloseTo(walk.z1, 4);
      expect(kerbLink.x1 - kerbLink.x0).toBeGreaterThan(1.6);
      for (const invalid of [1, 20, Infinity]) {
        const refused = await resolve({ ...request, params: { ...params, drive: invalid } });
        expect(refused.issue?.code).toBe("unsupported");
      }
    }
  });
  it("keeps one-storey and two-storey homes, entrances and annex pivots when thinning optional landscaping", async () => {
    const map = urbanExamples.find((x) => x.name === "Hillside homes")?.map;
    if (!map) throw Error("Missing residential exterior");
    async function sample(urbanDetail: number) {
      if (!map) throw Error("Missing residential exterior");
      const page = await openVectorGeneration({
        ...map,
        context: { ...map.context, urbanDetail },
      }).page({ page: { x: 0, z: 0 }, lod: 1 });
      expect(page.issues).toEqual([]);
      const find = (id: string) => page.instances.find((i) => i.id === id);
      const homes = page.instances.filter((i) => i.classId === "house");
      const trees = page.instances.filter((i) => i.id.includes(":lawn-") && i.classId === "tree");
      expect(homes.length).toBeGreaterThanOrEqual(5);
      expect(new Set(homes.map((i) => i.params?.floors)).size).toBeGreaterThan(1);
      expect(new Set(homes.map((i) => i.params?.roof)).size).toBeGreaterThan(1);
      expect(trees.length).toBeGreaterThan(urbanDetail ? 1 : -1);
      if (!urbanDetail) expect(trees).toHaveLength(0);
      let wingCount = 0;
      for (const item of homes) {
        const p = item.params;
        const paving = find(item.id + ":paving");
        const q = paving?.params;
        if (!p || !paving || q?.layout !== "garden-home") continue;
        const local = relative(item.at, item.yaw, paving.at);
        expect(local.x).toBeCloseTo(0);
        expect(local.z + Number(q.depth) / 2 - Number(q.apron) - Number(q.garden)).toBeCloseTo(
          Number(p.depth) / 2,
        );
        if (p.annex !== "garage" && p.annex !== "carport") continue;
        const x =
          ((p.annexSide === "right" ? 1 : -1) * (Number(p.width) + Number(p.annexWidth))) / 2;
        expect(q.drive).toBeCloseTo(x);
        wingCount++;
        for (const wall of page.instances.filter((i) => i.id.startsWith(item.id + ":front-"))) {
          const a = relative(item.at, item.yaw, wall.at);
          const half = Number(wall.params?.bays) * Number(wall.params?.pitch) * 0.5;
          expect(Math.abs(a.x) - half).toBeGreaterThan(1.1);
          expect(Math.abs(a.x - x) - half).toBeGreaterThan(1.6);
        }
      }
      expect(wingCount).toBeGreaterThan(1);
      return homes.map(({ id, yaw, at, params }) => ({ id, yaw, at, params }));
    }
    expect(await sample(1)).toEqual(await sample(0));
  }, 30000);
});

it("sets houses on measured level terraces and routes both walks and grass over actual grades", async () => {
  const map = urbanExamples.find((i) => i.name === "Hillside homes")?.map;
  if (!map) throw Error("Missing residential exterior");
  const surface = surfaceFor(map);
  const page = { x: 0, z: 0 };
  const worlds = openVectorGeneration(map);
  const near = await worlds.page({ page, lod: 0 });
  expect(near.issues).toEqual([]);
  const profiles = near.instances.filter(
    (i) => i.classId === "public-paving" && i.params?.layout === "garden-home",
  );
  expect(profiles.length).toBeGreaterThanOrEqual(4);
  // Count the *actual* structured-clone charge, not raw mesh lengths. A
  // single rejected Near packet would make the whole district disappear.
  const stamp = { page, lod: 0 as const, epoch: 1, revision: 1 };
  expect(packetBytes(readPacket({ stamp, result: near, elapsedMs: 0 }, stamp))).toBeLessThan(
    LIMITS.pageBytes - 1024 * 1024,
  );
  const rails = near.instances
    .filter((i) => i.classId === "fence" && i.id.includes(":front-"))
    .flatMap((i) => i.meshes);
  const normalRuns = new Set(rails.map((m) => m.normals?.buffer));
  expect(normalRuns.has(undefined)).toBe(false);
  expect(normalRuns.size).toBeLessThan(rails.length);
  expect(new Set(rails.map((m) => m.positions.buffer)).size).toBeGreaterThan(normalRuns.size);
  const houses = near.instances.filter((i) => i.classId === "house");
  const dining = near.instances.filter((i) => i.id.endsWith(":dining"));
  expect(dining.length).toBeGreaterThan(0);
  expect(dining.length).toBeLessThan(houses.length);
  expect(new Set(houses.map((i) => i.params?.roof)).size).toBeGreaterThan(1);
  expect(new Set(houses.map((i) => i.params?.roofColour)).size).toBeGreaterThan(4);
  for (const table of dining) {
    const id = table.id.slice(0, -7);
    const house = houses.find((i) => i.id === id);
    if (!house) continue;
    const pos = relative(house.at, house.yaw, table.at);
    expect(table.classId).toBe("park-table");
    expect(pos.z + 1.925).toBeLessThan(-Number(house.params?.depth) / 2);
    expect(Math.abs(table.at.y - house.at.y)).toBeLessThan(0.02);
    const orchard = near.instances.find((i) => i.id === id + ":orchard");
    if (orchard) expect(relative(house.at, house.yaw, orchard.at).x * pos.x).toBeLessThan(0);
  }
  const textures = new Set<Uint8Array>();
  let borders = 0,
    tallFans = 0,
    highest = 0;
  const lifts: number[] = [];
  let total = 0;
  for (const pad of profiles) {
    const stem = pad.id.slice(0, -7),
      house = near.instances.find((i) => i.id === stem);
    if (!house) continue;
    const p = pad.params;
    if (!p) throw Error("Missing pad recipe");
    const turf = near.instances.find((i) => i.id === stem + ":sward");
    expect(turf?.classId).toBe("grass");
    const s = turf?.meshes[0];
    if (!s) throw Error("Missing planting");
    if (!s.surfaceMap?.alpha || !s.surfaceMap.alphaCutoff)
      throw Error("Missing depth-tested blades");
    textures.add(s.surfaceMap.rgba);
    borders += Number(turf.params?.borders);
    expect(turf.meshes).toHaveLength(1);
    expect(s.indices.length / 3).toBeLessThan(4800);
    total += Number(turf.params?.clusters);
    const edge = Number(p.depth) / 2,
      front = edge - Number(p.apron),
      landing = front - Number(p.garden) + Number(p.landing);
    const dx = Math.cos(pad.yaw),
      dz = Math.sin(pad.yaw);
    let sill = 0,
      kerb = 0;
    for (const m of pad.meshes) {
      const nodes = m.positions,
        norm = m.normals;
      if (!norm) throw Error("Missing survey normals");
      for (let k = 0; k < nodes.length; k += 3) {
        if (Number(norm[k + 1]) < 0.9) continue;
        const x = Number(nodes[k]),
          z = Number(nodes[k + 2]),
          y = Number(nodes[k + 1]) + pad.at.y;
        if (z < landing + 0.001) {
          expect(y).toBeCloseTo(house.at.y, 4);
          sill++;
        }
        const ground = surface.groundAt({
          x: pad.at.x + x * dx + z * dz,
          z: pad.at.z - x * dz + z * dx,
        });
        expect(y).toBeGreaterThanOrEqual(ground - 0.001);
        if (z > edge - 0.001) {
          expect(Math.abs(ground + 0.23 - y)).toBeLessThan(0.07);
          kerb++;
        }
      }
    }
    expect(sill).toBeGreaterThan(0);
    expect(kerb).toBeGreaterThan(0);
    lifts.push(house.at.y);
    // There can be no ornamental blade or hedge occupying an access strip.
    let clear = true;
    for (let k = 0; k < s.positions.length; k += 3) {
      const x = Number(s.positions[k]),
        z = Number(s.positions[k + 2]);
      if (z > front && z < front + 1.9) {
        const d = Number(p.drive);
        if (!p.isolatedWalk || (x > (d < 0 ? d - 1.63 : -1.13) && x < (d > 0 ? d + 1.63 : 1.13)))
          clear = false;
      }
      if (z > front + 1.9) {
        if (z > edge - 0.28 || (!p.drive && Math.abs(x) < 0.83)) clear = false;
        // Every swale fan stores a root/tip pair at each end. Check
        // local heights instead of comparing two points on a steep road.
        if (k % 6 === 0) {
          const height = Number(s.positions[k + 4]) - Number(s.positions[k + 1]);
          highest = Math.max(height, highest);
          if (height > 0.45) {
            expect(Math.abs(x - Number(p.drive))).toBeGreaterThan(p.drive ? 2.63 : 1.83);
            tallFans++;
          }
        }
      }
      if (z > front - Number(p.garden) && z < front && Math.abs(x) < 1.13) clear = false;
      if (p.drive && z > front - Number(p.garden) && Math.abs(x - Number(p.drive)) < 1.63)
        clear = false;
    }
    expect(clear).toBe(true);
  }
  expect(Math.max(...lifts) - Math.min(...lifts)).toBeGreaterThan(0.1);
  expect(total).toBeGreaterThan(450);
  expect(textures.size).toBe(1);
  expect(borders).toBeGreaterThan(2);
  expect(tallFans).toBeGreaterThan(0);
  expect(highest).toBeLessThan(0.501);
  const movement = near.instances.filter(
    (i) => i.classId === "road" && Number(i.params?.grade) > 0.001,
  );
  expect(movement.length).toBeGreaterThan(0);
  const far = await worlds.page({ page, lod: 2 });
  expect(far.instances.some((i) => i.id.endsWith(":sward"))).toBe(false);
  const snowy = await openVectorGeneration({ ...map, context: { ...map.context, snow: 1 } }).page({
    page,
    lod: 1,
  });
  expect(snowy.instances.some((i) => i.id.endsWith(":sward"))).toBe(false);
}, 45000);
