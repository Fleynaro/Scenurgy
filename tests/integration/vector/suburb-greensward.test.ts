import { expect, it } from "vitest";
import {
  createResolver,
  openVectorGeneration,
  pageBounds,
  type PageResult,
} from "@scenurgy/generation-pack";
import { frontages, relative, streets } from "@scenurgy/generation-pack/urban";
import { surfaceFor } from "@scenurgy/generation-pack/terrain";
import { LIMITS } from "@scenurgy/generation-pack/authoring";
import { packetBytes, readPacket, type Stamp } from "../../../apps/client/generation/packet";
import { urbanExamples } from "../../../apps/client/generation/urban-examples";

const fringe = (p: PageResult) =>
  p.instances.filter(
    (i) => i.providerId === "generation:edge-flora" && i.params?.habitat === "meadow",
  );

it("leaves routes clear through a naturally planted wedge between private homes", async () => {
  const map = urbanExamples.find((i) => i.name === "Hillside homes")?.map;
  if (!map) throw Error("Missing garden district");
  const surface = surfaceFor(map),
    page = { x: 1, z: -1 };
  const stamp: Stamp = { page, lod: 0, epoch: 1, revision: 1 };
  const input = {
    map,
    page,
    bounds: pageBounds(page),
    contextAt: () => map.context ?? {},
    lod: stamp.lod,
    resolve: createResolver(),
    reservations: [],
  };
  const plan = streets(input, surface);
  const plots = frontages(plan, input, surface);
  const roadAreas = plan.paved.map((p) => p.run.bounds);
  // Independently resurvey the same boundary from the page across X=128.
  // Verify actual signed slot and kerb coordinates, not just an empty ID list.
  const other = { ...input, page: { x: 0, z: -1 }, bounds: pageBounds({ x: 0, z: -1 }) };
  const visitors = frontages(streets(other, surface), other, surface);
  let rotated = 0,
    seam = 0;
  const run = openVectorGeneration(map);
  const near = await run.page({ page, lod: 0 });
  const plants = fringe(near);
  expect(near.issues).toEqual([]);
  expect(packetBytes(readPacket({ stamp, result: near, elapsedMs: 0 }, stamp))).toBeLessThan(
    LIMITS.pageBytes,
  );
  expect(plants.length).toBeGreaterThan(5);
  expect(plants.some((i) => i.params?.brush)).toBe(true);
  expect(plants.some((i) => !i.params?.brush)).toBe(true);
  expect(new Set(plants.map((i) => i.meshes[0]?.surfaceMap?.rgba)).size).toBe(1);
  expect(new Set(plants.map((i) => i.meshes[0])).size).toBeLessThan(plants.length);
  for (const p of plants) {
    expect(p.classId).toBe("grass");
    expect(p.at.y).toBeCloseTo(surface.groundAt(p.at), 6);
    // Check actual bush tips, independent of the planner's height choice.
    // Even a 30% bank cannot lift a short cutout above one metre.
    const tall = p.meshes[0]?.positions.some((v, i) => i % 3 === 1 && v > 1);
    const clearance = tall ? 6.04 : 3.84;
    expect(
      roadAreas.some(
        ({ min, max }) =>
          p.at.x >= min.x - clearance &&
          p.at.x <= max.x + clearance &&
          p.at.z >= min.z - clearance &&
          p.at.z <= max.z + clearance,
      ),
    ).toBe(false);
    for (const lot of plots) {
      const { min, max } = lot.bounds;
      if (
        p.at.x < min.x - clearance ||
        p.at.x > max.x + clearance ||
        p.at.z < min.z - clearance ||
        p.at.z > max.z + clearance
      )
        continue;
      // A centred square of soil would overlap. Require the actual
      // narrow phase to retain 3.84 m from the full tilted corner and
      // 6.04 m for tall shrubs. This includes any projecting garage wing.
      expect(lot.returns).toHaveLength(0);
      expect(lot.kerbReach).toBeGreaterThan(0);
      const local = relative(lot.at, lot.yaw, p.at);
      const dx = Math.max(0, Math.abs(local.x) - Math.max(lot.width, lot.pavingWidth) / 2);
      const dz = Math.max(
        0,
        -local.z - lot.depth / 2,
        local.z - lot.depth / 2 - lot.verge - lot.kerbReach,
      );
      expect(Math.hypot(dx, dz)).toBeGreaterThan(clearance);
      if (Math.abs(Math.sin(2 * lot.yaw)) > 0.12) rotated++;
      if (p.at.x < 134.04) {
        const match = visitors.find((i) => i.id === lot.id);
        expect(match?.bounds).toEqual(lot.bounds);
        expect(match?.yaw).toEqual(lot.yaw);
        seam++;
      }
    }
  }
  expect(rotated).toBeGreaterThan(0);
  expect(seam).toBeGreaterThan(0);
  const mid = fringe(await run.page({ page, lod: 1 }));
  expect(mid.map((i) => [i.id, i.at])).toEqual(plants.map((i) => [i.id, i.at]));
  expect(fringe(await run.page({ page, lod: 2 }))).toHaveLength(0);
  for (const change of [{ density: 0 }, { urbanDetail: 0 }, { snow: 1 }]) {
    const quiet = openVectorGeneration({ ...map, context: { ...map.context, ...change } });
    const result = await quiet.page({ page, lod: 1 });
    expect(result.issues).toEqual([]);
    expect(fringe(result)).toHaveLength(0);
  }
}, 60000);
