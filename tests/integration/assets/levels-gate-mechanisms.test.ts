import { expect, it } from "vitest";
import { applyPose } from "@scenurgy/asset-sdk";
import { createMechanismState } from "@scenurgy/asset-runtime/mechanisms";
import gallery from "@scenurgy/levels-pack/gallery";
import { validateMechanismManifest } from "@scenurgy/asset-sdk/mechanisms";
import type { GalleryMesh } from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";

const card = gallery.find(({ id }) => id === "gate");
if (!card) throw Error("Missing standalone modular gate");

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
  ["split", 0, "chamfer"],
  ["iris", 1, "round"],
  ["shutter", 2, "square"],
  ["swing", 0, "vault"],
])(
  "has exactly the separately authored open geometry for %s at LOD %d",
  async (door, lod, profile) => {
    const params = { ...card.presets[0]?.values, door, lod, profile, endProfile: profile, cut: 1 };
    const closed = await card.build({ ...params, open: false });
    const open = await card.build({ ...params, open: true });
    const manifest = closed.mechanisms;
    validateMechanismManifest(manifest);
    const command = manifest.controls[0];
    if (!command) throw Error("No modular gate control");
    expect(command.initial).toBe(0);
    expect(manifest.controls).toHaveLength(1);
    const state = createMechanismState(manifest);
    state.setTarget(command, 1, 0);
    const poses = state.poses(command.durationTicks);
    const ids = new Set(command.outputs.map(({ part }) => part));
    expect([...ids].every((id) => !id.includes(".hinge") && !id.includes(".pad"))).toBe(true);
    const from = points(closed.meshes, ids),
      to = points(open.meshes, ids);
    let travel = 0,
      error = 0;
    expect(from.size).toBeGreaterThan(0);
    for (const id of ids) {
      const pose = poses.find((p) => p.part === id);
      const a = from.get(id),
        b = to.get(id);
      if (!pose || !a || !b) throw Error("Missing real gate stock");
      expect(a.length).toBe(b.length);
      for (const [i, v] of a.entries()) {
        const p = applyPose(v, { position: pose.translation, rotation: pose.rotation });
        const q = b[i];
        if (!q) throw Error("Mismatched folded stock");
        travel = Math.max(travel, Math.hypot(v[0] - q[0], v[1] - q[1], v[2] - q[2]));
        error = Math.max(error, Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]));
      }
    }
    expect(travel).toBeGreaterThan(0.2);
    expect(error).toBeLessThan(0.00003);
  },
  20000,
);
