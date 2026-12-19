import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import {
  openVectorGeneration,
  type Area,
  type Context,
  type Instance,
  type Line,
  type PageResult,
  type VectorMap,
} from "@scenurgy/generation-pack";
import { inlandGround } from "../../../asset-packs/generation/core/inland-ground";
import { prepareMap } from "../../../asset-packs/generation/core/prepare";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
import { russiaWorldExamples } from "../../../apps/client/generation/russia-world-examples";
import { urbanExamples } from "../../../apps/client/generation/urban-examples";

const p = (x: number, z: number) => ({ x, z });
const ring = (
  id: string,
  role: Area["role"],
  left: number,
  bottom: number,
  right: number,
  top: number,
  context?: Context,
): Area => ({
  id,
  kind: "area",
  role,
  points: [p(left, bottom), p(right, bottom), p(right, top), p(left, top)],
  ...(context && { context }),
});
const host = ring("Railway-workers-village", "settlement", -184, -145, 153, 145);
const road: Line = {
  kind: "line",
  role: "road",
  id: "School-approach",
  width: 8,
  points: [p(-124, -175), p(-124, 180)],
};
const context: Context = {
  region: "russia",
  era: "modern",
  density: 0.22,
  urbanRelief: 1,
  urbanSpread: 0,
};
const village = (seed: number): VectorMap => ({
  version: 1,
  mode: "exterior",
  seed,
  context,
  features: [host, road],
});
function field(page: PageResult) {
  expect(page.issues).toEqual([]);
  const data = new Map<string, number>(),
    grid = new SurfaceGrid(page.bounds);
  for (const instance of page.instances)
    for (const part of instance.meshes) {
      if (instance.classId === "road") for (const _ of grid.add(instance, part)) void _;
      if (part.part !== "terrain") continue;
      for (const _ of grid.add(instance, part)) void _;
      for (let i = 0; i < part.positions.length; i += 3) {
        const x = instance.at.x + part.positions[i]!,
          z = instance.at.z + part.positions[i + 2]!,
          y = instance.at.y + part.positions[i + 1]!;
        data.set(x + "," + z, y);
      }
    }
  expect(data.size).toBeGreaterThan(1000);
  return { data, grid };
}
function hard(result: PageResult) {
  let roads = 0;
  let solids = 0;
  const h = createHash("sha256");
  for (const i of result.instances) {
    if (i.classId === "terrain" || isAmbient(i)) continue;
    if (i.source === road.id) roads++;
    solids++;
    h.update(
      JSON.stringify([i.id, i.at, i.yaw, i.source, i.providerId, i.contact, i.context, i.params]),
    );
    for (const m of i.meshes) {
      h.update(JSON.stringify([m.part, m.material, m.surfaces, m.stock, m.color]));
      for (const blob of [m.positions, m.indices, m.normals, m.colors, m.flow, m.surfaceMap?.rgba])
        if (blob) h.update(Buffer.from(blob.buffer, blob.byteOffset, blob.byteLength));
    }
  }
  return { roads, solids, sha: h.digest("hex") };
}
const isAmbient = (i: Instance) =>
  i.providerId === "generation:edge-flora" || i.id.startsWith('["plant",');

it.each([613, 1403])(
  "retains real natural hill shoulders in adjacent native owners on dry seed %d",
  async (seed) => {
    const map = village(seed),
      run = openVectorGeneration(map),
      old = openVectorGeneration(map, { inlandShoulder: false });
    const west = { x: -1, z: -1 },
      east = { x: 0, z: -1 };
    const b1 = await old.page({ page: west, lod: 1 }),
      a1 = await run.page({ page: west, lod: 1 });
    const b2 = await old.page({ page: east, lod: 2 }),
      a2 = await run.page({ page: east, lod: 2 });
    const base = [field(b1), field(b2)],
      next = [field(a1), field(a2)];
    const roads = hard(b1);
    expect(roads.roads).toBeGreaterThan(0);
    expect(hard(a1)).toEqual(roads);
    expect(hard(a2)).toEqual(hard(b2));
    expect(a1.dependencies).toEqual(b1.dependencies);
    expect(a2.dependencies).toEqual(b2.dependencies);
    let peak = 0,
      lifted = 0,
      replay = 0,
      contact = 0,
      roadProbes = 0;
    for (let z = -128; z <= 0; z += 4) {
      const key = "0," + z,
        y = next[0]!.data.get(key)!;
      expect(y).toBe(next[1]!.data.get(key));
      if (y - base[0]!.data.get(key)! > 0.1) replay++;
    }
    for (const [i, n] of next.entries())
      for (const [key, y] of n.data) {
        const original = base[i]!.data.get(key)!;
        const d = y - original;
        expect(d).toBeGreaterThanOrEqual(-1e-5);
        expect(d).toBeLessThan(3.8);
        const [x, z] = key.split(",").map(Number) as [number, number];
        if (Math.abs(x + 124) <= 12) {
          expect(d).toBe(0);
          roadProbes++;
        }
        if (d > 0.15) {
          lifted++;
          peak = Math.max(peak, d);
          const n1 = n.grid.sample(x + 1.23, z + 0.89),
            b = base[i]!.grid.sample(x + 1.23, z + 0.89);
          if (n1?.kind === "terrain" && b?.kind === "terrain" && n1.y - b.y > 0.1) contact++;
          for (const near of [x + 4 + "," + z, x + "," + (z + 4)]) {
            const prev = base[i]!.data.get(near),
              current = n.data.get(near);
            if (prev !== undefined && current !== undefined)
              expect(Math.abs(current - prev - d)).toBeLessThan(0.361);
          }
        }
      }
    console.info("Rolling terrain", seed, { peak, lifted, replay, contact, roadProbes });
    expect(lifted).toBeGreaterThan(36);
    expect(peak).toBeGreaterThan(0.36);
    expect(replay).toBeGreaterThan(0);
    expect(contact).toBeGreaterThan(25);
    expect(roadProbes).toBeGreaterThan(100);
    // Compare the same physical station in both camera residency paths.
    // The full old massif regression checks the coarse skirt as well.
    const near = field(await run.page({ page: west, lod: 0 }));
    expect(near.data).toEqual(next[0]!.data);
  },
  45000,
);

it("reads no second survey when there is no valid explicit lowland request or dry authority", () => {
  const sample = village(613);
  const kama = russiaWorldExamples.find((x) => x.name.endsWith("Kama hillside gardens"))?.map;
  const america = urbanExamples.find((x) => x.name === "Island causeway")?.map;
  const swamp = ring("Preserve-lake", "lake", -32, -84, 36, -32);
  const river: Line = { ...road, id: "Authored-water", role: "river" };
  const noRequest = { ...sample, context: { region: "russia", era: "modern", density: 0.22 } };
  expect(kama && america).toBeTruthy();
  let called = 0;
  for (const m of [
    noRequest,
    { ...sample, context: { ...context, urbanRelief: 0 } },
    { ...sample, context: { ...context, region: "american" as const } },
    { ...sample, features: [...sample.features, swamp] },
    { ...sample, features: [...sample.features, river] },
    kama!,
    america!,
    { ...sample, features: [{ ...host, id: "~auto:unrequested" }, road] },
  ]) {
    const { prepared } = prepareMap(m);
    // IDs beginning with ~ may be rejected before the product can plan.
    if (!prepared) {
      expect(m.features[0]?.id.startsWith("~auto:")).toBe(true);
      continue;
    }
    expect(
      inlandGround(prepared, () => {
        called++;
        throw Error("ordinary authoring should not certify fill");
      }),
    ).toBeUndefined();
  }
  expect(called).toBe(0);
});

it.each([{ urbanRelief: 0 }, { region: "american" as const }, { landUse: "industrial" as const }])(
  "preserves a protected local author override %j",
  async (request) => {
    const seed = 1403,
      main = village(seed),
      mask = ring("Protected-outer-quarter", "context", -42, -127, 42, -42, request);
    const page = { x: 0, z: -1 },
      stamp = { page, lod: 2 as const };
    const map = { ...main, features: [...main.features, mask] };
    const base = field(await openVectorGeneration(map, { inlandShoulder: false }).page(stamp));
    const candidate = field(await openVectorGeneration(map).page(stamp));
    const admitted = field(await openVectorGeneration(main).page(stamp));
    const unrestrictedBase = field(
      await openVectorGeneration(main, { inlandShoulder: false }).page(stamp),
    );
    let blocked = 0;
    for (let x = 0; x <= 40; x += 4)
      for (let z = -124; z <= -44; z += 4) {
        const key = x + "," + z;
        expect(candidate.data.get(key)).toBe(base.data.get(key));
        const physical = admitted.data.get(key)! - unrestrictedBase.data.get(key)!;
        if (physical > 0.15) blocked++;
      }
    console.info("Rolling override", request, blocked);
    expect(blocked).toBeGreaterThan(20);
  },
  35000,
);

it("keeps an authored lake and a crossing stream on the exact legacy physical stage", async () => {
  const base = village(613);
  const lake = ring("Paper-mill-pond", "lake", 40, -96, 112, -50);
  const river: Line = {
    kind: "line",
    role: "river",
    id: "Pond-stream",
    width: 12,
    points: [p(74, -155), p(74, -78), p(95, 4)],
  };
  const map = { ...base, features: [...base.features, lake, river] };
  const stamp = { page: { x: 0, z: -1 }, lod: 2 as const };
  const old = await openVectorGeneration(map, { inlandShoulder: false }).page(stamp);
  const actual = await openVectorGeneration(map).page(stamp);
  expect(actual.issues).toEqual(old.issues);
  const onlyLandAndWater = (page: PageResult) =>
    page.instances.filter((i) => i.classId === "terrain" || i.classId === "water");
  expect(onlyLandAndWater(old).map((i) => i.classId)).toEqual(["terrain", "water"]);
  expect(onlyLandAndWater(actual)).toEqual(onlyLandAndWater(old));
}, 30000);
