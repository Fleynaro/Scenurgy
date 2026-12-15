import { describe, expect, it } from "vitest";
import { createResolver, openVectorGeneration } from "@scenurgy/generation-pack";
import { routeProviders, relative } from "@scenurgy/generation-pack/urban";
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
    for (const drive of [-7.25, 0, 7.25]) {
      const params = {
        layout: "garden-home",
        apron: 4.5,
        rise: 0.23,
        width: 22.4,
        depth: 33,
        garden: 9.8,
        drive,
      };
      const request = { id: "garden", classId: "public-paving", params, seed: 3, lod: 0 as const };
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
      expect(walk.x1 - walk.x0).toBeCloseTo(params.width);
      expect(walk.z1 - walk.z0).toBeCloseTo(1.9);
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
