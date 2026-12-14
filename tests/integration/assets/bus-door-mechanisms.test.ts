import { expect, it } from "vitest";
import { applyPose } from "@scenurgy/asset-sdk";
import { createMechanismState } from "@scenurgy/asset-runtime/mechanisms";
import gallery from "@scenurgy/vehicles-pack/gallery";
import type { GalleryMesh } from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";

const card = gallery.find(({ id }) => id === "passenger-bus");
if (!card) throw Error("Missing installed bus");

function points(meshes: readonly GalleryMesh[], owners: ReadonlySet<string>): Map<string, Vec3[]> {
  const found = new Map<string, Vec3[]>();
  for (const m of meshes)
    for (const { part, firstIndex, indexCount } of m.surfaces ?? [
      { part: m.part, firstIndex: 0, indexCount: m.indices.length },
    ]) {
      if (!owners.has(part)) continue;
      const list = found.get(part) ?? [];
      for (const i of m.indices.subarray(firstIndex, firstIndex + indexCount))
        list.push([
          m.positions[3 * i] ?? NaN,
          m.positions[3 * i + 1] ?? NaN,
          m.positions[3 * i + 2] ?? NaN,
        ]);
      found.set(part, list);
    }
  return found;
}

it.each([
  ["swing", "near", 33, 70, "four"],
  ["swing", "mid", 33, 70, "four"],
  ["swing", "far", 33, 70, "four"],
  ["folding", "near", 8, 82, "two"],
  ["folding", "mid", 33, 70, "four"],
  ["sliding", "near", 3, 13, "four"],
  ["sliding", "far", 13, 83, "four"],
  ["split", "mid", 9, 72, "two"],
])(
  "opens one %s entrance on a bent, scaled bus at %s, %d→%d",
  async (mode, lod, from, to, leaves) => {
    const params = {
      ...card.presets[0]?.values,
      sections: 2,
      firstAngle: 21,
      doorSide: "both",
      doorMechanism: mode,
      doorLeaves: leaves,
      foldingLeaves: leaves,
      doorCount: 3,
      scale: 1.15,
      lod,
    };
    const appointed = await card.build({ ...params, doorOpen: from });
    const target = await card.build({ ...params, doorOpen: to });
    const manifest = appointed.mechanisms;
    const control = manifest?.controls.find((m) => m.path?.[0] === "section1");
    if (!control || !manifest) throw Error("Missing swing door controls");
    expect(manifest.controls.length).toBeGreaterThanOrEqual(3);
    expect(new Set(manifest.controls.map((m) => m.path?.join("/"))).size).toBe(
      manifest.controls.length,
    );
    if (mode === "swing")
      expect(control.outputs.some(({ part }) => part.endsWith(".pivot"))).toBe(false);
    const state = createMechanismState(manifest);
    state.setTarget(control, Number(to) / 100, 0);
    const poses = state.poses(68);
    const own = new Set(control.outputs.map(({ part }) => part));
    const start = points(appointed.meshes, own),
      end = points(target.meshes, own);
    expect(start.size).toBeGreaterThan(2);
    let max = 0,
      distance = 0;
    for (const part of own) {
      const before = start.get(part),
        after = end.get(part);
      const pose = poses.find((p) => p.part === part);
      if (!before || !after || !pose?.rotation) throw Error("Missing articulated surface");
      expect(before.length).toBe(after.length);
      for (const [i, v] of before.entries()) {
        const a = applyPose(v, { position: pose.translation, rotation: pose.rotation });
        const b = after[i];
        if (!b) throw Error("Mismatched door stock");
        max = Math.max(max, Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]));
        distance = Math.max(distance, Math.hypot(v[0] - b[0], v[1] - b[1], v[2] - b[2]));
      }
    }
    expect(distance).toBeGreaterThan(0.03);
    expect(max).toBeLessThan(0.00001);
    expect(
      poses
        .filter(({ part }) => !own.has(part))
        .every(
          ({ translation, rotation }) => translation.every((x) => x === 0) && rotation?.[3] === 1,
        ),
    ).toBe(true);
  },
  20000,
);
