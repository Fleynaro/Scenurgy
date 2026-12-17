import assert from "node:assert/strict";
import { expect, it } from "vitest";
import {
  LIMITS, openVectorGeneration, pageBounds,
  type Area, type Instance, type Page, type VectorMap,
} from "@scenurgy/generation-pack";
import { surfaceFor } from "@scenurgy/generation-pack/terrain";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
import { packetBytes, readPacket } from "../../../apps/client/generation/packet";
import { russiaWorldExamples } from "../../../apps/client/generation/russia-world-examples";
/* eslint-disable no-restricted-imports -- This test needs physical contact and surveyed terrain sockets. */
import { prepareMap } from "../../../asset-packs/generation/core/prepare";
import { offset } from "../../../asset-packs/generation/urban/metric";

function example(suffix: string): VectorMap {
  const map = russiaWorldExamples.find(x => x.name.endsWith(suffix))?.map;
  assert(map);
  return map;
}
const western = example("Western hillside quarter");
const target = (page: Page, x: number, z: number, side: "n" | "e" | "s", no: number) => ({
  page, id: JSON.stringify(["streets", "Border-towns", "parcel", x, z, side, no]) + ":paving",
});
const cases = [
  target({ x: -2, z: 2 }, -4, 1, "n", 2),
  target({ x: -4, z: 2 }, -7, 0, "e", 3),
];

function contact(page: Page, items: readonly Instance[]) {
  const grid = new SurfaceGrid(pageBounds(page));
  for (const item of items) for (const mesh of item.meshes)
    for (const _ of grid.add(item, mesh)) { /* consume the staging iterator */ }
  return grid;
}

it("joins two low private turf cuts to native height and material, retaining their front walks", async () => {
  const ready = prepareMap(western).prepared;
  assert(ready);
  const run = openVectorGeneration(western);
  for (const { page, id } of cases) {
    const field = surfaceFor(ready.forPage(page));
    let reference: (number | undefined)[] | undefined;
    for (const lod of [2, 1, 0] as const) {
      const result = await run.page({ page, lod });
      expect(result.issues).toEqual([]);
      const stamp = { page, lod, epoch: 8, revision: 1 };
      expect(packetBytes(readPacket({ stamp, result, elapsedMs: 0 }, stamp))).toBeLessThan(LIMITS.pageBytes);
      const yard = result.instances.find(i => i.id === id);
      const lawn = yard?.meshes.filter(m => m.part === "lawn0").at(-1);
      const home = result.instances.find(i => i.id === id.slice(0, -7));
      assert(yard && lawn && home);
      assert(lawn.indices.length > 36 && lawn.indices.length <= 36 * 8 * 3 + 48);
      expect(lawn.surfaces?.map(s => s.part)).toEqual(["lawn0"]);
      if (lod === 2) {
        const ground = result.instances.find(i => i.classId === "terrain" && i.providerId === "generation:relief")?.meshes[0];
        expect(lawn.groundProfile).toBe("soil");
        assert(ground?.surfaceMap && lawn.surfaceMap);
        expect(lawn.surfaceMap.rgba).toBe(ground.surfaceMap.rgba);
        expect(yard.meshes.filter(m => m.part === "lawn0")).toHaveLength(2);
      } else expect(lawn.groundProfile).toBe("sod");
      const grid = contact(page, result.instances);
      const back = -Number(yard.params?.depth) / 2, width = Number(yard.params?.width);
      let valid = 0;
      const sampled: (number | undefined)[] = [];
      for (const q of [-0.32, -0.08, 0.13, 0.29]) {
        const path = (z: number) => {
          const p = offset(yard.at, yard.yaw, q * width, back + z);
          return { point: p, hit: grid.sample(p.x, p.z), dirt: field.groundAt(p) };
        };
        const outside = path(-0.035), toe = path(0.035), crown = path(2.8);
        sampled.push(toe.hit?.y, crown.hit?.y);
        if (outside.hit?.kind !== "terrain" || toe.hit?.kind !== "walk" || crown.hit?.kind !== "walk") continue;
        expect(Math.abs(outside.hit.y - toe.hit.y)).toBeLessThan(0.014);
        expect(Math.abs(toe.hit.y - toe.dirt)).toBeLessThan(0.013);
        expect(toe.hit.ny).toBeGreaterThan(0.985);
        expect(crown.hit.y - toe.hit.y).toBeGreaterThan(0.075);
        expect(Math.abs(crown.hit.y - home.at.y)).toBeLessThan(0.001);
        valid++;
      }
      expect(valid).toBeGreaterThan(0);
      if (!reference) reference = sampled;
      else for (const [i, h] of sampled.entries()) {
        const old = reference[i];
        if (old !== undefined && h !== undefined) expect(Math.abs(old - h)).toBeLessThan(.0001);
        else expect(h).toBe(old);
      }
      const lane = yard.meshes.find(m => m.part.startsWith("walk"));
      assert(lane && lane.indices.length === 36, "Front pedestrian stock must not be replaced by turf");
      const center = (j: number) => {
        const vals = lane.positions.filter((_, k) => k % 3 === j);
        return (Math.min(...vals) + Math.max(...vals)) / 2;
      };
      const f = offset(yard.at, yard.yaw, center(0), center(2));
      expect(grid.sample(f.x, f.z)?.kind).toBe("walk");
    }
  }
}, 38_000);

it("keeps the protected orchard, stock flat courts and compact hillside footings intact", async () => {
  const source = example(" · River town");
  const amendments: Area[] = source.features.flatMap(f =>
    f.kind === "area" && ["South-lanes", "Upper-yard-pocket"].includes(f.id) ? [{
      ...f, id: "Ground-audit-" + f.id, role: "context", priority: 1,
      context: { urbanRelief: 1, ...(f.context?.density === undefined ? {} : { density: f.context.density }) },
    }] : []);
  const river = await openVectorGeneration({ ...source, features: [...source.features, ...amendments] })
    .page({ page: { x: -2, z: -2 }, lod: 2 });
  expect(river.issues).toEqual([]);
  const id = JSON.stringify(["streets", "River-town", "parcel", -3, -2, "e", 0]);
  const yard = river.instances.find(i => i.id === id + ":paving");
  const tree = river.instances.find(i => i.id === id + ":orchard");
  assert(yard && tree);
  const protectedLawn = yard.meshes.find(m => m.part === "lawn0");
  // Colour work may separate the cap into a homogeneous draw. The original
  // tall rear contact and the tree remain in the original support frame.
  assert(protectedLawn);
  const base = Math.min(...protectedLawn.positions.filter((_, i) => i % 3 === 2));
  const rim = Array.from({ length: protectedLawn.positions.length / 3 }, (_, i) => i * 3)
    .filter(i => Math.abs(Number(protectedLawn.positions[i + 2]) - base) < .0001);
  expect(rim.length).toBeGreaterThan(3);
  const visibleWall = Math.max(...rim.map(i => Number(protectedLawn.positions[i + 1]))) -
    Math.min(...rim.map(i => Number(protectedLawn.positions[i + 1])));
  expect(visibleWall).toBeGreaterThan(.2);
  const flat = await openVectorGeneration(western).page({ page: { x: -4, z: 2 }, lod: 2 });
  const old = target({ x: -4, z: 2 }, -7, 2, "s", 1).id;
  expect(flat.instances.find(i => i.id === old)?.meshes.find(m => m.part === "lawn0")?.indices.length).toBe(36);
  const slope = await openVectorGeneration(example("Kama hillside gardens")).page({ page: { x: -2, z: 1 }, lod: 2 });
  const bearing = slope.instances.filter(i => i.meshes.some(m => m.part === "retained-house-footing"));
  expect(bearing.length).toBeGreaterThan(3);
  expect(bearing.every(i => !i.meshes.some(m => m.part === "lawn0"))).toBe(true);
}, 24_000);
