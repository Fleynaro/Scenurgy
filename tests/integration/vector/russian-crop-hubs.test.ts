import { openVectorGeneration, type Instance, type VectorMap } from "@scenurgy/generation-pack";
import { packetBytes, readPacket } from "../../../apps/client/generation/packet";
import { intersects, windowBounds } from "../../../apps/client/generation/window";
import { expect, it } from "vitest";

const hub = (item: Instance) => item.classId === "junction";
const key = (item: Instance) => item.id;

function town(seed: number): VectorMap {
  return { version: 1, mode: "exterior", seed,
    context: { region: "russia", era: "modern", density: 0.47, urbanDetail: 0.91, cost: 0.36 },
    features: [{ id: "Ural", kind: "area", role: "settlement", points: [
      { x: -174, z: -166 }, { x: 310, z: -166 }, { x: 310, z: 306 }, { x: -174, z: 306 },
    ] }] };
}

// Native intersections are not points. Include the arm inclined to the
// boundary: the last indexed kerb vertex can be well outside the centre.
function extremity(i: Instance) {
  const c = Math.cos(i.yaw), s = Math.sin(i.yaw);
  let x = -Infinity, z = 0;
  for (const mesh of i.meshes) for (const index of mesh.indices) {
    const u = Number(mesh.positions[3 * index]), v = Number(mesh.positions[3 * index + 2]);
    const at = i.at.x + u * c + v * s;
    if (at > x) {
      x = at;
      z = i.at.z - u * s + v * c;
    }
  }
  return { x, z };
}

function crossing(arms: number, region: "american" | "russia"): VectorMap {
  const a = { x: -61, z: 41 };
  const ends = [{ x: 22, z: 69 }, { x: -112, z: 105 },
    { x: -134, z: 4 }, { x: -46, z: -25 }];
  return { seed: 176, version: 1, mode: "exterior",
    context: { region, era: "modern", urbanRelief: 1 },
    // Isolate the test drawing from a generated regional collector
    // crossing its outer arms. The second test keeps real macro infill.
    features: [
      { id: "Meadow", kind: "area", role: "field", points: [
        { x: -1600, z: -1600 }, { x: 1600, z: -1600 },
        { x: 1600, z: 1600 }, { x: -1600, z: 1600 },
      ], context: { cultivation: 0, plantCover: 0 } },
      ...ends.slice(0, arms).map((b, i) => ({
        id: "Arm" + i, kind: "line" as const, role: "road" as const, width: i % 2 ? 9 : 12, points: [a, b],
      })),
    ] };
}

it("retains each signed corner and unchanged full owner across two-, three- and four-arm cuts", async () => {
  const page = { x: -1, z: 0 };
  for (const arms of [2, 3, 4]) for (const region of ["russia", "american"] as const) {
    const session = openVectorGeneration(crossing(arms, region));
    for (const lod of [0, 1, 2] as const) {
      const full = await session.page({ page, lod });
      expect(full.issues).toEqual([]);
      const hubs = full.instances.filter(hub);
      expect(hubs).toHaveLength(1);
      const junction = hubs.find(h => Math.hypot(h.at.x + 61, h.at.z - 41) < 0.001);
      if (!junction) throw Error("Missing " + region + " hub: " + arms);
      const { x, z } = extremity(junction);
      expect(x - junction.at.x).toBeGreaterThan(1);
      const crop = { min: { x: x - 0.005, z: z - 0.005 }, max: { x: x + 0.005, z: z + 0.005 } };
      expect(intersects(junction, crop)).toBe(true);
      const tip = await session.page({ page, lod, crop });
      expect(tip.issues).toEqual([]);
      const kept = tip.instances.filter(hub);
      const visible = (i: Instance) => intersects(i, crop);
      expect(kept.filter(visible).map(key)).toEqual(hubs.filter(visible).map(key));
      expect(kept.find(i => i.id === junction.id)).toEqual(junction);
      const clear = await session.page({ page, lod, crop: windowBounds({ x: 1, z: 1 }, 0) });
      expect(clear.issues).toEqual([]);
      expect(clear.instances.filter(hub).map(key)).toEqual(region === "russia" ? [] : hubs.map(key));
      const again = await session.page({ page, lod });
      expect(again.issues).toEqual([]);
      expect(again.instances.filter(hub)).toEqual(hubs);
    }
  }
}, 30000);

it("matches actual visible neighbouring hubs and leaves their utilities and traffic intact", async () => {
  const crop = windowBounds({ x: 0, z: 0 }, 1);
  let removed = 0, visible = 0;
  for (const seed of [138, 909]) {
    const session = openVectorGeneration(town(seed));
    for (const page of [{ x: -2, z: 1 }, { x: -2, z: 0 }, { x: 1, z: 2 }]) {
      for (const lod of [0, 1, 2] as const) {
        const full = await session.page({ page, lod });
        const partial = await session.page({ page, lod, crop });
        expect(full.issues).toEqual([]);
        expect(partial.issues).toEqual([]);
        const before = full.instances.filter(hub), after = partial.instances.filter(hub);
        const kept = before.filter(i => intersects(i, crop));
        expect(after.filter(i => intersects(i, crop))).toEqual(kept);
        const visiblePost = (item: Instance) =>
          ["service-pole", "traffic-sign", "traffic-signal", "overhead-utility-line"].includes(item.classId)
          && intersects(item, crop);
        expect(partial.instances.filter(visiblePost).map(key)).toEqual(full.instances.filter(visiblePost).map(key));
        visible += kept.length;
        removed += before.length - after.length;
        const stamp = { page, lod, revision: 1, epoch: 1 };
        const bytes = packetBytes(readPacket({ result: partial, stamp, elapsedMs: 0 }, stamp));
        console.log("HubCrop", seed, page.x, page.z, lod, before.length, after.length, kept.length, bytes);
        if (seed === 138 && page.x === -2 && page.z === 1 && lod === 1) {
          expect(before).toHaveLength(2);
          expect(after).toHaveLength(0);
          // A clipped owner used to transfer 130,634 B for just two visible streets.
          expect(bytes).toBeLessThan(138000);
        }
      }
    }
  }
  expect(removed).toBeGreaterThan(0);
  expect(visible).toBeGreaterThan(0);
}, 30000);
