import { ResidentGround } from "../../../apps/client/games/drive/ground";
import { stepWalk, type WalkPose } from "../../../apps/client/games/city/walk";
import type { DriveGround } from "../../../apps/client/games/drive/contact";
import { breachBuilding } from "@scenurgy/asset-runtime";
import { describe, it, expect } from "vitest";
import { createResolver, type Instance } from "@scenurgy/generation-pack";
import { measureBuilding } from "../../../apps/client/generation/packet";
import { buildingContact } from "../../../apps/client/games/drive/building-contact";
const families = [
  ["house", "houses", { width: 12, depth: 10, floors: 2, plinth: 0.36 }],
  [
    "apartment",
    "apartments",
    {
      width: 21,
      depth: 14,
      floors: 3,
      sections: 1,
      footprint: "bar",
      annex: "none",
      twist: 0,
      taper: 0,
      driftX: 0,
      driftZ: 0,
    },
  ],
  ["commercial", "commercial", { purpose: "office", width: 30, depth: 22, floors: 3 }],
  ["industrial", "industrial", { width: 24, depth: 32, floors: 2, serviceRooms: "paired" }],
] as const;
describe("occupied native buildings", () => {
  it.each(families)("resolves %s", async (classId, family, controls) => {
    const resolve = createResolver([], { domain: "exterior" });
    let previous = Infinity;
    let contact: string | undefined;
    for (const lod of [0, 1, 2] as const) {
      const { asset, issue } = await resolve({
        id: "native",
        classId,
        providerId: "buildings." + family,
        seed: 476,
        lod,
        params: { ...controls, interior: true },
      });
      if (!asset) throw Error(JSON.stringify(issue));
      const item: Instance = { ...asset, id: "home", yaw: 0, at: { x: 64, y: 0, z: 64 } };
      const stats = measureBuilding(asset.meshes, true);
      const work = buildingContact(item);
      let r = work.next();
      while (!r.done) r = work.next();
      const parts = r.value ?? [];

      expect(stats.bytes).toBeLessThan(previous);
      previous = stats.bytes;
      const profile = JSON.stringify(parts.slice().sort((a, b) => a.id.localeCompare(b.id)));
      contact ??= profile;
      expect(profile === contact).toBe(true);
      const ground = new ResidentGround({ instances: [item], center: { x: 0, z: 0 }, radius: 0 });
      const street: DriveGround = {
        nearby: ground.nearby.bind(ground),
        sample: (x, z, y) =>
          ground.sample(x, z, y) ?? { x, y: 0, z, nx: 0, ny: 1, nz: 0, kind: "terrain" },
      };
      let pose: WalkPose = { x: 64, z: 64 + controls.depth / 2 + 3, y: 0, yaw: Math.PI };
      for (let j = 0; j < 350; j++) {
        const next = stepWalk(
          street,
          pose,
          { right: 0, forward: 1, running: false, yaw: Math.PI },
          1 / 120,
        );
        if (next.blocked || next.waiting) {
          const near: string[] = [];
          ground.nearby(next.x, next.z, 0.4, (b) => {
            if (
              Math.abs(b.x - next.x) < b.halfWidth + 0.4 &&
              Math.abs(b.z - next.z) < b.halfLength + 0.4 &&
              b.yMin < next.y + 1.85
            )
              near.push(b.id);
          });
          throw Error(JSON.stringify({ family, next, near }).slice(0, 600));
        }
        pose = next;
      }
      expect(pose.structural).toBe(true);
      // Approach the lowest flight along its actual direction. The selected fixtures
      // have one shaft, so the first two risers define the approach vector.
      const steps = parts.filter((b) => b.role === "StairTread").sort((a, b) => a.yMax - b.yMax);
      const [a, b] = steps;
      if (!a || !b) throw Error("Missing stair stock");
      const yaw = Math.atan2(b.x - a.x, b.z - a.z);
      let stair: WalkPose = {
        x: a.x - Math.sin(yaw) * 0.48,
        z: a.z - Math.cos(yaw) * 0.48,
        y: pose.y,
        yaw,
      };
      for (let j = 0; j < 120; j++) {
        const next = stepWalk(
          street,
          stair,
          { right: 0, forward: 1, running: false, yaw },
          1 / 120,
        );
        if (next.blocked || next.waiting)
          throw Error(JSON.stringify({ family, next, part: a.part }).slice(0, 800));
        stair = next;
      }
      expect(stair.y).toBeGreaterThan(pose.y + 0.45);
      const partition = parts.find((b) => b.role === "Partition" && b.yMin < 1 && b.yMax > 2);
      if (!partition) throw Error("No room wall in " + family);
      const delta = breachBuilding(item.meshes, {
        point: [partition.x - 64, 1.5, partition.z - 64],
        radius: 1.55,
      });
      expect(delta.changed).toBeGreaterThan(0);
      expect(measureBuilding(delta.meshes, true).bytes).toBeGreaterThan(0);
    }
  });
});

it("rejects occupancy of an explicitly unfinished frame", async () => {
  const resolve = createResolver([], { domain: "exterior" });
  const result = await resolve({
    id: "frame",
    classId: "house",
    providerId: "buildings.houses",
    lod: 0,
    seed: 4,
    params: { unfinished: true, interior: true },
  });
  expect(result.asset).toBeUndefined();
  expect(result.issue).toBeDefined();
});

it.each([
  [
    "commercial",
    "commercial",
    { purpose: "exhibition", plan: "open", width: 30, depth: 22, floors: 1, elevator: false },
  ],
  [
    "industrial",
    "industrial",
    { width: 28, depth: 30, floors: 1, serviceRooms: "open", freightLift: false },
  ],
] as const)("keeps a partition-free %s hall accessible", async (classId, family, controls) => {
  const resolve = createResolver([], { domain: "exterior" });
  const result = await resolve({
    id: "hall",
    classId,
    providerId: "buildings." + family,
    lod: 2,
    seed: 12,
    params: { ...controls, interior: true },
  });
  if (!result.asset) throw Error(JSON.stringify(result.issue));
  const work = buildingContact({ ...result.asset, id: "hall", yaw: 0, at: { x: 60, y: 0, z: 60 } });
  let r = work.next();
  while (!r.done) r = work.next();
  expect(r.value?.some((b) => b.walkTread)).toBe(true);
  expect(r.value?.some((b) => b.role === "Partition")).toBe(false);
});
